import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Favourite from './Favourite';

test('loads a customer favorite and removes it from the saved list', async () => {
  localStorage.setItem('access_token', 'access-token');
  localStorage.setItem('foodify_favorite_ids', JSON.stringify([3]));
  global.fetch = jest.fn((url) => {
    if (url === 'http://127.0.0.1:8000/food/favorites/') return Promise.resolve({ ok: true, json: async () => [{ MenuID: 3, foodname: 'Dhokla', Description: 'Fresh', Price: '100.00', SalePrice: '90.00', IsAvailable: true }] });
    return Promise.resolve({ ok: true, status: 204 });
  });
  render(<MemoryRouter><Favourite /></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Dhokla' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  await waitFor(() => expect(screen.getByText('No favorites saved yet')).toBeInTheDocument());
  expect(localStorage.getItem('foodify_favorite_ids')).toBe('[]');
});
