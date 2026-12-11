import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Loaded with --import before every test file.
process.env.NODE_ENV = 'test';
process.env.DEV_FIXED_OTP = '123456';
process.env.PAYMENT_PROVIDER = 'sandbox';
process.env.SANDBOX_SETTLE_MS = '300';
// Test uploads go to a throwaway folder, not server/uploads.
process.env.UPLOAD_DIR = join(tmpdir(), `ofc-test-uploads-${process.pid}`);
