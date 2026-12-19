process.env.JWT_SECRET = 'test-secret-key-for-unit-tests';
process.env.JWT_EXPIRES_IN = '1h';

const { signToken, verifyToken } = require('../../src/utils/jwt');
const upload = require('../../src/middleware/upload');

describe('Security Unit Tests', () => {
  test('signToken includes unique jti claim', () => {
    const t1 = signToken('user1', 'candidate');
    const t2 = signToken('user1', 'candidate');
    const d1 = verifyToken(t1);
    const d2 = verifyToken(t2);
    expect(d1.jti).toBeDefined();
    expect(d2.jti).toBeDefined();
    expect(d1.jti).not.toBe(d2.jti);
  });

  test('validatePdfMagicBytes accepts valid %PDF- header and rejects spoofed content', () => {
    const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>', 'ascii');
    const fakePdf = Buffer.from('<html><script>alert(1)</script></html>', 'ascii');
    expect(upload.validatePdfMagicBytes(validPdf)).toBe(true);
    expect(upload.validatePdfMagicBytes(fakePdf)).toBe(false);
    expect(upload.validatePdfMagicBytes(Buffer.from('PDF'))).toBe(false);
  });
});
