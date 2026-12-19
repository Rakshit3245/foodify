import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Order from './Order';

test('renders order details and food image', async () => {
  localStorage.setItem('access_token', 'access-token');
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => [{
      OrderID: 41,
      FoodName: 'Dhokla',
      FoodImage: 'https://example.com/dhokla.jpg',
      FoodQuantity: 2,
      OrderStatus: 'Pending',
      Total: '266.00',
      OrderPlaceDateTime: '2026-10-07T10:00:00Z',
    }],
  });

  render(<Order />);

  await waitFor(() => expect(screen.getByText('Order #41')).toBeInTheDocument());
  expect(screen.getByText('Dhokla × 2')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Dhokla' })).toHaveAttribute('src', 'https://example.com/dhokla.jpg');
  expect(screen.getByText('₹266.00')).toBeInTheDocument();
});

test('allows a pending order to be cancelled and refreshes order history', async () => {
  localStorage.setItem('access_token', 'access-token');
  const pending = { OrderID: 52, FoodName: 'Khandvi', FoodQuantity: 1, OrderStatus: 'Pending', Total: '100.00' };
  const cancelled = { ...pending, OrderStatus: 'Cancelled' };
  global.fetch = jest.fn((url) => {
    if (url.endsWith('/food/orders/52/cancel/')) return Promise.resolve({ ok: true, json: async () => cancelled });
    return Promise.resolve({ ok: true, json: async () => [global.fetch.mock.calls.some(([request]) => request.endsWith('/cancel/')) ? cancelled : pending] });
  });
  render(<MemoryRouter><Order /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel order' }));
  await waitFor(() => expect(screen.getByText('Cancelled')).toBeInTheDocument());
  expect(global.fetch).toHaveBeenCalledWith('http://127.0.0.1:8000/food/orders/52/cancel/', expect.objectContaining({ method: 'POST' }));
});

test('shows loading until the first customer order request completes', async () => {
  localStorage.setItem('access_token', 'access-token');
  let finishRequest;
  global.fetch = jest.fn(() => new Promise((resolve) => { finishRequest = resolve; }));

  render(<Order />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading your orders...');

  await act(async () => {
    finishRequest({ ok: true, json: async () => [] });
  });
  expect(await screen.findByText('No current orders')).toBeInTheDocument();
  expect(screen.getByText('No past orders yet')).toBeInTheDocument();
});

test('shows an error and retries without showing a false empty history', async () => {
  localStorage.setItem('access_token', 'access-token');
  global.fetch = jest.fn()
    .mockRejectedValueOnce(new Error('Network unavailable'))
    .mockResolvedValue({ ok: true, json: async () => [] });

  render(<Order />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable');
  expect(screen.queryByText('No current orders')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('No current orders')).toBeInTheDocument();
});
