import { expect, test } from '@playwright/test';

const prompt = 'Busco casa en León de 2 millones con 3 depa, sector norte y CP 37100';
const summary = 'Casa en venta en León, sector norte, CP 37100, entre $1,800,000 y $2,200,000 MXN, 3 recámaras como mínimo. Interpreté «3 depa» como 3 recámaras.';
const criteria = {
  operacion_id: '1',
  tipo_id: '1',
  zona_id: null,
  sector: 'NORTE',
  codigo_postal: '37100',
  precio_min: '1800000.00',
  precio_max: '2200000.00',
  moneda: 'MXN',
  habitaciones_min: 3,
  banos_min: null,
  amenidad_ids: [],
};

test('shows the interpretation after an empty search and restores the original sentence for editing', async ({ page }) => {
  await page.route('**/api/v1/chatbot/consultas', async route => {
    expect(route.request().postDataJSON()).toEqual({ texto: prompt });
    await route.fulfill({ json: {
      estado: 'SIN_RESULTADOS', criterios: criteria, interpretacion: summary,
      aclaracion: null, resultados: [],
    } });
  });
  await page.goto('/');
  const catalogSearch = page.getByPlaceholder('Buscar propiedades...', { exact: true }).filter({ visible: true }).first();
  await catalogSearch.fill(prompt);
  await catalogSearch.press('Enter');
  await expect(page.getByText(summary, { exact: true })).toBeVisible();
  await expect(page.getByText('Sin coincidencias', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Abrir asistente virtual' }).click();
  const chat = page.getByRole('dialog', { name: 'Asistente INMO' });
  const input = chat.getByRole('textbox', { name: 'Consulta al asistente' });
  await input.fill(prompt);
  await input.press('Enter');
  await expect(chat.getByText('No encontramos propiedades con estos filtros.', { exact: false })).toBeVisible();
  await expect(chat.getByText('Interpreté «3 depa» como 3 recámaras.', { exact: false })).toBeVisible();
  await chat.getByRole('button', { name: 'Editar búsqueda', exact: true }).click();
  await expect(input).toHaveValue(prompt);
  await expect(input).toBeFocused();
});

test('uses the interpreted filters on the mobile map', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/busquedas?*', route => route.fulfill({
    json: { items: [], next_cursor: null },
  }));
  await page.route('**/api/v1/chatbot/consultas', route => route.fulfill({ json: {
    estado: 'RESULTADOS', criterios: criteria, interpretacion: summary,
    aclaracion: null, resultados: [],
  } }));
  await page.goto('/map');
  const input = page.getByPlaceholder('Busca propiedades en León...', { exact: true }).filter({ visible: true });
  const paginatedSearch = page.waitForRequest(request => {
    if (!request.url().includes('/api/v1/busquedas?')) return false;
    return request.postDataJSON().codigo_postal === '37100';
  });
  await input.fill(prompt);
  await input.press('Enter');
  const request = await paginatedSearch;
  const { zona_id: _zone, banos_min: _bathrooms, ...expected } = criteria;
  expect(request.postDataJSON()).toEqual(expected);
  await expect(page.getByRole('status').filter({ hasText: summary })).toBeVisible();
  await expect(input).toHaveValue(prompt);
});
