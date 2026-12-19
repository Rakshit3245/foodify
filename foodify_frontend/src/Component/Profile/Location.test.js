import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import Location from './Location';

test('loads authenticated saved locations', async () => {
  localStorage.setItem('access_token', 'access-token');
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => [{ id: 1, address: '1 Main Street', country: 'India', state: 'Gujarat', city: 'Ahmedabad', pincode: '380001' }],
  });

  render(<Location addressData={{}} handleInputChange={jest.fn()} handleAddLocation={jest.fn()} />);
  await waitFor(() => expect(screen.getByText('1 Main Street')).toBeInTheDocument());
  expect(global.fetch).toHaveBeenCalledWith(
    'http://127.0.0.1:8000/api/user/addresses/',
    expect.objectContaining({ headers: { Authorization: 'Bearer access-token' } }),
  );
});
