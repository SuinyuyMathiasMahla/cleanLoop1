// Warms the mobile web bundle once, so the first mobile test does not wait on Metro.
export default async function globalSetup() {
  const html = await (await fetch('http://localhost:8090')).text();
  const src = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
  if (src) await fetch(new URL(src, 'http://localhost:8090'));
}
