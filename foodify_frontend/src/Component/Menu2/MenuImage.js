import React, { useState } from 'react';

const fallback = '/Logo.png';

// API images may be Cloudinary paths or fully qualified URLs.
export default function MenuImage({ image, alt = '', ...props }) {
  const source = !image ? fallback
    : /^(https?:\/\/|\/)/i.test(image) ? image
      : `https://res.cloudinary.com/drnj3k06u/${image}`;
  const [failedSource, setFailedSource] = useState(null);
  return <img {...props} alt={alt} src={source === failedSource ? fallback : source}
    onError={() => { if (source !== fallback) setFailedSource(source); }} />;
}
