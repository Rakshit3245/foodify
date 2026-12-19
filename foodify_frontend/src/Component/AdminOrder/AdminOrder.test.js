import React from 'react';
import { act, render, screen } from '@testing-library/react';
import AdminOrder from './AdminOrder';

afterEach(() => {
  jest.restoreAllMocks();
});

test('orders table can be reached by keyboard and has an accessible name', async () => {
  localStorage.setItem('access_token', 'admin-token');
  jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => [] });

  render(<AdminOrder />);

  const tableRegion = await screen.findByRole('region', { name: 'Orders table' });
  expect(tableRegion).toHaveAttribute('tabindex', '0');
  expect(screen.getByRole('table')).toBeInTheDocument();
  expect(screen.getByText('No orders found.')).toBeInTheDocument();
});

test('shows a loading status before the first orders request completes', async () => {
  localStorage.setItem('access_token', 'admin-token');
  let finishRequest;
  jest.spyOn(global, 'fetch').mockImplementation(() => new Promise((resolve) => { finishRequest = resolve; }));

  render(<AdminOrder />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading orders...');

  await act(async () => {
    finishRequest({ ok: true, json: async () => [] });
  });
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.getByText('No orders found.')).toBeInTheDocument();
});

test('shows an error without presenting the failed request as an empty order list', async () => {
  localStorage.setItem('access_token', 'admin-token');
  jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Network unavailable'));

  render(<AdminOrder />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable');
  expect(screen.queryByText('No orders found.')).not.toBeInTheDocument();
});
