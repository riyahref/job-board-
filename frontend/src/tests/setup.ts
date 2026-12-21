import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Pages are loaded when they are opened, and the first load has to be compiled.
configure({ asyncUtilTimeout: 5000 });
