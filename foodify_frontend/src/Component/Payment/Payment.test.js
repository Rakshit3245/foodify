import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Payment from './Payment';

describe('Payment', () => {
  beforeEach(() => {
    localStorage.clear();
    global.fetch = jest.fn();
  });

  test('completes COD payment and clears checkout state', async () => {
    localStorage.setItem('access_token', 'access-token');
    localStorage.setItem('checkout_order_id', '42');
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ order_id: 42, payment_id: 7 }),
    });

    render(
      <MemoryRouter>
        <Payment />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:8000/food/payments/',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ order_id: '42', payment_method: 'COD' }),
      }),
    ));
    await waitFor(() => expect(localStorage.getItem('checkout_order_id')).toBeNull());
  });
});
