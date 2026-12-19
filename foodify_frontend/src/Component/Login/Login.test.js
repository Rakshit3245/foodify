import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import Login from './Login';

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

test('logs in with valid credentials and stores the access token', async () => {
  axios.post.mockResolvedValue({ data: { access_token: 'access-token' } });
  render(<MemoryRouter><Login /></MemoryRouter>);

  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Pass12345' } });
  fireEvent.click(screen.getByRole('button', { name: 'Login' }));

  await waitFor(() => expect(axios.post).toHaveBeenCalledWith(
    'http://127.0.0.1:8000/api/user/login/',
    { email: 'user@example.com', password: 'Pass12345' },
  ));
  expect(localStorage.getItem('access_token')).toBe('access-token');
});

test('shows validation errors for empty login fields', () => {
  render(<MemoryRouter><Login /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Login' }));
  expect(screen.getByText('Email is required')).toBeInTheDocument();
  expect(screen.getByText('Password is required')).toBeInTheDocument();
});
