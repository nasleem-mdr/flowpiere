import { useLayoutEffect, useRef, useState } from 'react';

// Tinggi area = sisa layar di bawah posisi halaman, supaya selalu bisa di-scroll
export default function useFillHeight() {
  const ref = useRef(null);
  const [height, setHeight] = useState();
  useLayoutEffect(() => {
    const measure = () => setHeight(window.innerHeight - Math.max(0, ref.current.getBoundingClientRect().top));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return [ref, height];
}
