import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import FavoriteButton from './FavoriteButton';

test('saves a menu item to the signed-in customer favorites', async () => {
  localStorage.setItem('access_token', 'access-token');
  localStorage.removeItem('foodify_favorite_ids');
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ MenuID: 9 }) });
  render(<FavoriteButton menuId={9} />);
  fireEvent.click(screen.getByRole('button', { name: '♡ Save favorite' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Saved to favorites' })).toBeDisabled());
  expect(JSON.parse(localStorage.getItem('foodify_favorite_ids'))).toEqual([9]);
  expect(global.fetch).toHaveBeenCalledWith('http://127.0.0.1:8000/food/favorites/', expect.objectContaining({ method: 'POST' }));
});
