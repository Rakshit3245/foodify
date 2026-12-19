describe('API base URL configuration', () => {
  const originalValue = process.env.REACT_APP_API_BASE_URL;

  afterEach(() => {
    if (originalValue === undefined) {
      delete process.env.REACT_APP_API_BASE_URL;
    } else {
      process.env.REACT_APP_API_BASE_URL = originalValue;
    }
    jest.resetModules();
  });

  test('keeps the existing local backend as the default', () => {
    delete process.env.REACT_APP_API_BASE_URL;
    jest.resetModules();

    expect(require('./apiBase').API_BASE_URL).toBe('http://127.0.0.1:8000');
  });

  test('uses the configured backend and removes trailing slashes', () => {
    process.env.REACT_APP_API_BASE_URL = 'http://127.0.0.1:8001/';
    jest.resetModules();

    expect(require('./apiBase').API_BASE_URL).toBe('http://127.0.0.1:8001');
  });
});
