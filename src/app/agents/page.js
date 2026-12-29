'use client';
// The Agents page now lives in program management.
import { useEffect } from 'react';
export default function AgentsMoved() {
  useEffect(() => { window.location.replace('/manage#agents'); }, []);
  return <p style={{ fontFamily: 'system-ui', padding: 24 }}>Opening Agents… <a href="/manage#agents">Tap here</a> if nothing happens.</p>;
}
