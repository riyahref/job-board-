/** Invented people for the public demo. The first one belongs to the account behind "Try as candidate". */
const role = (title, company, start, end, ...bullets) => ({ title, company, start, end, bullets });
const study = (degree, field, institution, startYear, endYear) => ({ degree, field, institution, startYear, endYear });
const project = (name, ...bullets) => ({ name, bullets });

module.exports = [
  {
    key: 'candidate', name: 'Meera Nair', headline: 'Junior full stack developer', city: 'Bhopal', state: 'Madhya Pradesh',
    summary: 'Full stack developer with a year of work on Node.js services and React pages.',
    skills: ['JavaScript', 'TypeScript', 'Node.js', 'Express', 'MongoDB', 'React', 'HTML', 'CSS', 'Jest', 'Git', 'Python', 'SQL'],
    experience: [
      role('Software Developer', 'Copperleaf Studio', '2025-07', null,
        'Built REST API endpoints in Node.js and Express for a booking product', 'Cut the slowest MongoDB query from 900 ms to 60 ms with an index',
        'Wrote Jest tests for the payment flow and ran them in GitHub Actions'),
      role('Web Development Intern', 'Copperleaf Studio', '2025-01', '2025-06', 'Built React pages in TypeScript from Figma designs'),
    ],
    projects: [project('Lab Queue', 'Built a React and Node.js app that lets students book lab time, with JWT sign-in')],
    education: [study('B.Tech', 'Computer Science', 'Hillcrest Institute of Technology', 2021, 2025)],
    // Where the demo candidate has applied: company, job, status.
    applications: [
      ['lanternfold', 'Backend Engineer, Node.js', 'interview_scheduled', 9], ['brackenlow', 'Junior Full Stack Developer', 'shortlisted', 6],
      ['quillmere', 'Full Stack Developer Intern (MERN)', 'pending', 2], ['ferrowick', 'Junior Python Developer, Tools', 'rejected', 14],
    ],
  },
  {
    key: 'arjun', name: 'Arjun Pillai', headline: 'Backend developer, Node.js and Redis', city: 'Kochi', state: 'Kerala',
    summary: 'Backend developer who enjoys queues, caches and quiet on-call weeks.',
    skills: ['Node.js', 'Express', 'MongoDB', 'Redis', 'Docker', 'Git', 'TypeScript'],
    experience: [role('Backend Developer', 'Saltpine Systems', '2024-06', null,
      'Designed a REST API in Node.js and Express that serves 40 partner shops', 'Added Redis caching, which halved the load on MongoDB',
      'Packaged four services with Docker')],
    projects: [], education: [study('B.E.', 'Information Technology', 'Westmoor College of Engineering', 2020, 2024)],
    applications: [['lanternfold', 'Backend Engineer, Node.js', 'shortlisted', 8]],
  },
  {
    key: 'sana', name: 'Sana Qureshi', headline: 'Recent graduate, web development', city: 'Lucknow', state: 'Uttar Pradesh',
    summary: 'Recent graduate looking for a first job in web development.',
    skills: ['JavaScript', 'HTML', 'CSS', 'Express', 'MongoDB', 'Git'],
    experience: [], projects: [project('Recipe Box', 'Made a recipe site with JavaScript and CSS', 'Stored the recipes in MongoDB')],
    education: [study('BCA', 'Computer Applications', 'Riverside Degree College', 2023, 2026)],
    applications: [['lanternfold', 'Backend Engineer, Node.js', 'pending', 1], ['lanternfold', 'Frontend Developer, React', 'pending', 1]],
  },
  {
    key: 'dev', name: 'Dev Malhotra', headline: 'Frontend developer, React and accessibility', city: 'Chandigarh', state: 'Punjab',
    summary: 'Frontend developer who tests with a keyboard and a slow phone.',
    skills: ['React', 'TypeScript', 'HTML', 'CSS', 'Jest', 'Accessibility', 'Figma', 'Git'],
    experience: [role('Frontend Developer', 'Mossgate Media', '2024-08', null,
      'Rebuilt the article page in React and TypeScript, and made it load in half the time', 'Fixed accessibility problems found with screen reader users',
      'Tested shared components with Jest')],
    projects: [], education: [study('B.Tech', 'Computer Science', 'Northfield Technical University', 2020, 2024)],
    applications: [['lanternfold', 'Frontend Developer, React', 'reviewed', 5]],
  },
  {
    key: 'kavya', name: 'Kavya Reddy', headline: 'Senior backend engineer, payments', city: 'Hyderabad', state: 'Telangana',
    summary: 'Backend engineer with nine years in payments and order systems.',
    skills: ['Java', 'Spring Boot', 'PostgreSQL', 'Kafka', 'AWS', 'Kubernetes', 'Node.js'],
    experience: [
      role('Senior Backend Engineer', 'Bluethorn Commerce', '2021-03', null,
        'Lead the checkout service, written in Java and Spring Boot on PostgreSQL', 'Moved order events to Kafka without losing a single order',
        'Run the service on AWS with Kubernetes and mentor three engineers'),
      role('Backend Engineer', 'Pinegrove Software', '2017-07', '2021-02', 'Built invoicing APIs in Java and PostgreSQL'),
    ],
    projects: [], education: [study('B.Tech', 'Computer Science', 'Hillcrest Institute of Technology', 2013, 2017)],
    applications: [['lanternfold', 'Senior Backend Engineer, Checkout', 'interview_scheduled', 10]],
  },
  {
    key: 'imran', name: 'Imran Ali', headline: 'Backend engineer, Node.js and PostgreSQL', city: 'Pune', state: 'Maharashtra',
    summary: 'Backend engineer moving from web shops to larger systems.',
    skills: ['Node.js', 'PostgreSQL', 'AWS', 'Docker', 'Git'],
    experience: [role('Backend Engineer', 'Cedarline Retail', '2022-09', null,
      'Maintain the stock service in Node.js and PostgreSQL', 'Moved nightly reports to AWS Lambda')],
    projects: [], education: [study('B.E.', 'Computer Engineering', 'Westmoor College of Engineering', 2018, 2022)],
    applications: [['lanternfold', 'Senior Backend Engineer, Checkout', 'reviewed', 7]],
  },
  {
    key: 'nisha', name: 'Nisha Verma', headline: 'Test engineer, browser automation', city: 'Indore', state: 'Madhya Pradesh',
    summary: 'Test engineer who removes unreliable tests before adding new ones.',
    skills: ['TypeScript', 'Playwright', 'Cypress', 'Postman', 'CI/CD', 'GitHub Actions'],
    experience: [role('QA Engineer', 'Amberfield Travel', '2023-04', null,
      'Wrote 180 browser tests in TypeScript and Playwright', 'Run them for every change in GitHub Actions', 'Test partner APIs with Postman')],
    projects: [], education: [study('B.Sc.', 'Computer Science', 'Riverside Degree College', 2019, 2022)],
    applications: [['lanternfold', 'QA Automation Engineer', 'accepted', 20]],
  },
  {
    key: 'tara', name: 'Tara Bose', headline: 'Data analyst, retail', city: 'Kolkata', state: 'West Bengal',
    summary: 'Analyst who writes the conclusion first and the chart second.',
    skills: ['SQL', 'Excel', 'Power BI', 'Python', 'Statistics'],
    experience: [role('Junior Data Analyst', 'Willowmart', '2024-10', null,
      'Answer questions from the buying team with SQL and Excel', 'Built the weekly sales dashboard in Power BI')],
    projects: [], education: [study('B.Sc.', 'Statistics', 'Eastbridge University', 2021, 2024)],
    applications: [['lanternfold', 'Data Analyst, Marketplace', 'shortlisted', 4]],
  },
  // These two applied nowhere. They chose to be found, so talent search has someone to find.
  {
    key: 'zoya', name: 'Zoya Fernandes', headline: 'Python developer, APIs and data', city: 'Panaji', state: 'Goa', isDiscoverable: true,
    summary: 'Python developer who likes small services with clear limits.',
    skills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker', 'AWS', 'Redis'],
    experience: [role('Python Developer', 'Harborlight Logistics', '2022-02', null,
      'Built the tracking API in Python and FastAPI on PostgreSQL', 'Deploy with Docker on AWS')],
    projects: [], education: [study('B.Tech', 'Information Technology', 'Northfield Technical University', 2017, 2021)], applications: [],
  },
  {
    key: 'kabir', name: 'Kabir Anand', headline: 'Full stack developer, MERN', city: 'Jaipur', state: 'Rajasthan', isDiscoverable: true,
    summary: 'Full stack developer who has taken two products from first page to first customer.',
    skills: ['React', 'Node.js', 'Express', 'MongoDB', 'TypeScript', 'Docker', 'Redis'],
    experience: [role('Full Stack Developer', 'Kiteworth Labs', '2023-01', null,
      'Built a scheduling product with React, Node.js, Express and MongoDB', 'Added a Redis queue for reminder messages')],
    projects: [], education: [study('B.E.', 'Computer Science', 'Hillcrest Institute of Technology', 2018, 2022)], applications: [],
  },
];
