import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import MenuImage from './MenuImage';

test.each([null, '', undefined])('missing image %s uses the local fallback', (image) => {
  const { container } = render(<MenuImage image={image} />);
  expect(container.querySelector('img')).toHaveAttribute('src', '/Logo.png');
});

test.each([
  ['image/upload/dhokla.jpg', 'https://res.cloudinary.com/drnj3k06u/image/upload/dhokla.jpg'],
  ['https://example.test/dhokla.jpg', 'https://example.test/dhokla.jpg'],
  ['/food/dhokla.jpg', '/food/dhokla.jpg'],
])('loads %s and recovers from a failed photo without a retry loop', (image, source) => {
  const { container, rerender } = render(<MenuImage image={image} alt="Dhokla" />);
  const photo = container.querySelector('img');
  expect(photo).toHaveAttribute('src', source);
  fireEvent.error(photo);
  expect(photo).toHaveAttribute('src', '/Logo.png');
  fireEvent.error(photo);
  expect(photo).toHaveAttribute('src', '/Logo.png');
  rerender(<MenuImage image="image/upload/new.jpg" alt="New dish" />);
  expect(photo).toHaveAttribute('src', 'https://res.cloudinary.com/drnj3k06u/image/upload/new.jpg');
});
