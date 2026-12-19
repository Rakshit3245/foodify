import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import Register from './Register';

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

test('registers a user with validated form data', async () => {
  axios.post.mockResolvedValue({ data: { msg: 'Register successful' } });
  render(<MemoryRouter><Register /></MemoryRouter>);

  const values = {
    'First Name': 'Test',
    'Last Name': 'User',
    Email: 'test@example.com',
    'Mobile Number': '9000000000',
    Password: 'Pass12345',
    'Confirm Password': 'Pass12345',
  };
  Object.entries(values).forEach(([label, value]) => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  });
  fireEvent.click(screen.getByRole('button', { name: 'Register' }));

  await waitFor(() => expect(axios.post).toHaveBeenCalledWith(
    'http://127.0.0.1:8000/api/user/register/',
    expect.objectContaining({
      name: 'Test User',
      email: 'test@example.com',
      phone_number: '9000000000',
      role: 'user',
    }),
  ));
});

test('shows validation errors for invalid registration data', () => {
  render(<MemoryRouter><Register /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Register' }));
  expect(screen.getByText('First name is required')).toBeInTheDocument();
  expect(screen.getByText('Last name is required')).toBeInTheDocument();
  expect(screen.getByText('Email is required')).toBeInTheDocument();
});
