import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import About from './About';

test('opens one FAQ answer without overlapping the question list', () => {
  render(<About />);
  const question = screen.getByRole('button', { name: 'What is Foodify?' });
  fireEvent.click(question);
  const answer = screen.getByText(/Foodify is an online platform/);
  expect(answer).toBeVisible();
  expect(question).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(question);
  expect(answer).not.toBeVisible();
  expect(document.querySelectorAll('.q-a')).toHaveLength(5);
});
