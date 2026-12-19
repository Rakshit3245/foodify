import { render, screen } from '@testing-library/react';
import App from './App';

jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
}));

test('renders the customer application', () => {
  localStorage.removeItem('access_token');
  render(<App />);
  expect(screen.getAllByRole('link', { name: 'Home' }).length).toBeGreaterThan(0);
});
