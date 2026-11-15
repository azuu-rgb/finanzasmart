process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://finanzas:finanzas@localhost:5432/finanzasmart_test';
process.env.DISABLE_THROTTLE = '1';
process.env.NODE_ENV = 'test';
