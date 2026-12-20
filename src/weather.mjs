export async function fetchWeather({ city, latitude, longitude }, request = fetch) {
  if (typeof city !== 'string' || !city.trim() || !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude, longitude, current: 'temperature_2m,weather_code,is_day', timeformat: 'unixtime',
  });
  const r = await request(url, { signal: AbortSignal.timeout(9000), redirect: 'error' });
  if (!r.ok) throw new Error('Open-Meteo HTTP ' + r.status);
  const { current: c } = await r.json();
  if (!Number.isFinite(c?.temperature_2m) || !Number.isInteger(c.weather_code) ||
      !Number.isFinite(c.time) || ![0, 1].includes(c.is_day)) return null;
  return {
    city, celsius: c.temperature_2m, code: c.weather_code,
    day: c.is_day === 1, time: new Date(c.time * 1000).toISOString(),
  };
}
