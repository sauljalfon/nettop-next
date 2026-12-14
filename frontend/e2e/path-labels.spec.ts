import { expect, test, type APIRequestContext, type Page } from './fixtures'
import { findAggBb, fitted, openRackInPhysical } from './helpers'
import { fixes } from './models-api'

// M5d 4a Task 6 (Q4, D61): the path card names each cable by its label.

const LABEL = 'מעבר PANEL-A → HDF-01'

const unitBlock = (page: Page, id: string) =>
  page.locator(`.rack-block[data-equipment-id="${id}"]`)
const chosenUnit = (page: Page) => page.getByTestId('rack-chosen')

const label = (request: APIRequestContext, text: string) =>
  fixes(request, [{ kind: 'links', id: 'cable-a02', details: { label: text } }])

// The acceptance fixture's cables have no labels: this spec gives one its own
// and clears it afterwards, so the lane's other specs see the fixture as seeded.
test.afterEach(async ({ request }) => {
  await label(request, '')
})

test('PS-15 the path card shows a cable’s label above its line and the other cables’ IDs in grey; a click on the label opens the cable card; the Trace drawing shows no names', async ({
  page,
  request,
}) => {
  await label(request, LABEL)
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await unitBlock(page, 'edge-17').click()
  await chosenUnit(page).locator('[data-endpoint-id="edge-17:p1"]').click()

  const card = page.getByTestId('path-bar')
  const cables = card.getByTestId('path-cable')
  await expect(cables).toHaveCount(4)
  await expect(card.getByTestId('path-cable-name')).toHaveCount(4)

  // The labelled cable: its label, whole in the tooltip, isolated as a name.
  const named = card.locator('[data-link="cable-a02"]')
  const name = named.getByTestId('path-cable-name')
  await expect(name).toHaveAttribute('data-labelled', 'true')
  await expect(name).toHaveText(LABEL)
  await expect(name.locator('bdi[dir="auto"]')).toHaveAttribute('title', LABEL)
  // Above its line.
  const nameBox = (await name.boundingBox())!
  const lineBox = (await named.locator('.cable-line').boundingBox())!
  expect(nameBox.y + nameBox.height).toBeLessThanOrEqual(lineBox.y + 1)

  // The others: their IDs, in the muted mono.
  for (const id of ['cable-a01', 'cable-a03', 'cable-a04']) {
    const other = card
      .locator(`[data-link="${id}"]`)
      .getByTestId('path-cable-name')
    await expect(other).toHaveAttribute('data-labelled', 'false')
    await expect(other).toHaveText(id)
    await expect(other).toHaveAttribute('class', /\bid\b/)
  }

  // A click on the label opens the cable card (D52): the line is still the button.
  await name.click()
  const cableCard = page.getByTestId('cable-card')
  await expect(cableCard).toBeVisible()
  await expect(cableCard.getByRole('heading')).toContainText(LABEL)
  await expect(cableCard).toContainText('cable-a02')
  await page.keyboard.press('Escape')
  await expect(cableCard).toHaveCount(0)
  await expect(
    card.getByRole('button', { name: /^Cable cable-a02/ }),
  ).toBeFocused()

  // The Trace page's drawing stays as it is until part 6: no names. Find AGG / BB
  // is the Details panel's (in Physical, Explore opens the equipment page instead).
  await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
  await findAggBb(page)
  const trace = page.getByTestId('trace-page')
  await expect(trace.getByTestId('path-cable').first()).toBeVisible()
  await expect(trace.getByTestId('path-cable-name')).toHaveCount(0)
})
