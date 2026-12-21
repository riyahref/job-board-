/** Regression: without Cloudinary settings, uploads looked like a temporary fault and queued deletions of nothing. */
const STORAGE_VARS = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];

const mockFileDeletion = { add: jest.fn(), find: jest.fn(), deleteOne: jest.fn() };
jest.mock('../../src/models/FileDeletion', () => mockFileDeletion);

const load = (configured) => {
  for (const name of STORAGE_VARS) {
    if (configured) process.env[name] = 'x';
    else delete process.env[name];
  }
  let modules;
  jest.isolateModules(() => {
    modules = {
      cloudinary: require('../../src/config/cloudinary'),
      upload: require('../../src/middleware/upload'),
    };
  });
  return modules;
};

afterEach(() => {
  jest.clearAllMocks();
  STORAGE_VARS.forEach((name) => delete process.env[name]);
});

describe('resume storage without Cloudinary settings', () => {
  test('an upload is refused clearly, without retrying or queueing a deletion', async () => {
    const { cloudinary, upload } = load(false);
    const uploadStream = jest.spyOn(cloudinary.uploader, 'upload_stream');

    await expect(upload.uploadResumeToPrivateStorage(Buffer.from('%PDF-1.4'))).rejects.toMatchObject({
      statusCode: 503,
      code: 'STORAGE_NOT_CONFIGURED',
      message: 'Resume storage is not available on this server yet.',
    });
    expect(uploadStream).not.toHaveBeenCalled();
    expect(mockFileDeletion.add).not.toHaveBeenCalled();
  });

  test('a download link is an operational 503, not an unexplained 500', () => {
    const { upload } = load(false);
    expect(() => upload.getSignedResumeUrl('job-board-resumes/x')).toThrow(
      expect.objectContaining({ statusCode: 503, isOperational: true, code: 'STORAGE_NOT_CONFIGURED' })
    );
  });

  test('a deletion stays queued, because the file may exist in the account configured later', async () => {
    const { upload } = load(false);
    await upload.deleteResumeFromStorage('job-board-resumes/x');
    expect(mockFileDeletion.add).toHaveBeenCalledWith('job-board-resumes/x');
  });

  test('the hourly deletion retry waits and keeps its records', async () => {
    load(false);
    let retryFileDeletions;
    jest.isolateModules(() => {
      ({ retryFileDeletions } = require('../../src/services/aiAnalysis'));
    });
    await retryFileDeletions();
    expect(mockFileDeletion.find).not.toHaveBeenCalled();
    expect(mockFileDeletion.deleteOne).not.toHaveBeenCalled();
  });
});

describe('resume storage with Cloudinary settings', () => {
  test('is reported as configured only when all three are set', () => {
    const { cloudinary } = load(true);
    expect(cloudinary.isStorageConfigured()).toBe(true);
    expect(cloudinary.isStorageConfigured({ CLOUDINARY_CLOUD_NAME: 'n', CLOUDINARY_API_KEY: 'k' })).toBe(false);
  });

  test('an upload goes to Cloudinary', async () => {
    const { cloudinary, upload } = load(true);
    jest.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation((options, done) => ({
      end: () => done(null, { secure_url: 'https://res.example/x', public_id: options.public_id }),
    }));
    const stored = await upload.uploadResumeToPrivateStorage(Buffer.from('%PDF-1.4'));
    expect(stored.url).toBe('https://res.example/x');
    expect(stored.publicId).toMatch(/^job-board-resumes\//);
  });
});
