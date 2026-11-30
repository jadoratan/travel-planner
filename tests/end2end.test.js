import { test, expect } from '@playwright/test';
import { newUser, signUp, logIn, openSignUpPage, submitSignUpForm, logOut } from './helpers/auth';
import {
    createTrip,
    expectCurrentTrip,
    tripButton,
    expectManualEntryEnabled,
    expectManualEntryDisabled,
} from './helpers/trips';
import { fillManualEntry, openPopup, openEditPopup, entryCard } from './helpers/manualEntry';

//signup, login, new trip, add transport, log out, log in, modify, create, delete, new trip, create, navigate to old trip
test('end-to-end 1', async ({ page }) => {
  const user = newUser({ firstName: 'Joe', lastName: 'Bruin', dob: '09/18/1919' });
  const transportEntry = {
    label: 'transportation',
    button: /transportation/i,
    values: {
      type: 'Flight',
      depart_location: 'LAX',
      arrive_location: 'HND',
      depart_date: '2027-04-01',
      depart_time: '10:30',
      arrive_date: '2027-04-02',
      arrive_time: '14:45',
      cost: '850.00',
      confirmation: 'NH105',
    },
    // TransportInfoDisplayCard: "<mode>: <from> -> <to>" and "ID: <confirmation>"
    savedText: ['Flight: LAX -> HND', 'ID: NH105'],
    edits: { type: 'Train', arrive_location: 'NRT', confirmation: 'NH211' },
    editedText: ['Train: LAX -> NRT', 'ID: NH211'],
  };

  const activityEntry = {
    label: 'activity',
    button: /activity/i,
    values: {
      name: 'Fushimi Inari Hike',
      location: 'Kyoto',
      date: '2027-04-05',
      start_time: '08:00',
      end_time: '11:00',
      cost: '0',
    },
    savedText: ['Fushimi Inari Hike', 'at Kyoto'],
  }

  const activityEntryCarlsbad = {
    label: 'activity',
    button: /activity/i,
    values: {
      name: 'Build Sandcastles',
      location: 'Beach',
      date: '2027-06-15',
      start_time: '08:00',
      end_time: '11:00',
      cost: '0',
    },
    savedText: ['Build Sandcastles', 'at Beach'],
  }

  //helper fxns
  async function expectEntryShown(page, savedText) {
    for (const text of savedText) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
  }

  async function expectEntryShown(page, texts) {
  for (const text of texts) {
    await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  }
  }

  async function expectEntryNotShown(page, texts) {
    for (const text of texts) {
      await expect(page.getByText(text, { exact: true })).toHaveCount(0);
    }
  }

  async function openDeletePopup(page, text) {
      await entryCard(page, text).getByRole('button', { name: 'Delete' }).click();
      await expect(openPopup(page).getByRole('heading', { name: 'Delete Entry?' })).toBeVisible();
  }

  async function searchTrips(page, text) {
    const searchBar = page.getByRole('textbox', { name: 'Search trips' });
    await searchBar.fill(text);
    await searchBar.press('Enter');
  }

  // signUp + logIn
  await signUp(page, user);
  await logIn(page, user);

  //create a trip
  await expectManualEntryDisabled(page);
  await createTrip(page, {
        name: 'Tokyo Spring Getaway',
        destination: 'Tokyo, Japan',
        startDate: '2027-04-02',
        endDate: '2027-04-10',
  });
  await expect(tripButton(page, 'Tokyo Spring Getaway')).toBeVisible();
  await expectManualEntryEnabled(page);

  //create a new transportation
  await page.getByRole('button', { name: transportEntry.button }).click();
  await fillManualEntry(page, transportEntry.values);
  
  await expect(openPopup(page)).toBeHidden();
  await expectEntryShown(page, transportEntry.savedText);
  
  //log out + log in
  await logOut(page);
  await logIn(page, user);

  //see the trip
  await expect(tripButton(page, 'Tokyo Spring Getaway')).toBeVisible();

  //see the transportation
  await expectManualEntryEnabled(page);
  await expectEntryShown(page, transportEntry.savedText);

  //modify transportation
  await openEditPopup(page, transportEntry.savedText[0]);
  await fillManualEntry(page, transportEntry.edits);
  
  //see updates
  await expect(openPopup(page)).toBeHidden();
  await expectEntryShown(page, transportEntry.editedText);
  await expectEntryNotShown(page, transportEntry.savedText);

  //create an activity
  await page.getByRole('button', { name: activityEntry.button }).click();
  await fillManualEntry(page, activityEntry.values);
  
  await expect(openPopup(page)).toBeHidden();
  await expectEntryShown(page, activityEntry.savedText);

  //delete it
  await openDeletePopup(page, 'Fushimi Inari Hike');
  await openPopup(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(entryCard(page, 'Fushimi Inari Hike')).toBeVisible();
  
  await openDeletePopup(page, 'Fushimi Inari Hike');
  await openPopup(page).getByRole('button', { name: 'Delete' }).click();
  await expect(entryCard(page, 'Fushimi Inari Hike')).toHaveCount(0);


  //create a new trip 2
  await createTrip(page, {
        name: 'Carlsbad Summer Trip',
        destination: 'Carlsbad, CA',
        startDate: '2027-06-10',
        endDate: '2027-06-17',
  });
  await expect(tripButton(page, 'Carlsbad Summer Trip')).toBeVisible();

  //create activity for new trip 2
  await page.getByRole('button', { name: activityEntryCarlsbad.button }).click();
  await fillManualEntry(page, activityEntryCarlsbad.values);
  
  await expect(openPopup(page)).toBeHidden();
  await expectEntryShown(page, activityEntryCarlsbad.savedText);

  //move back to trip 1
  await searchTrips(page, 'tokyo');
  await expect(tripButton(page, 'Tokyo Spring Getaway')).toBeVisible();
  await expect(tripButton(page, 'Carlsbad Summer Trip')).toHaveCount(0);

  await tripButton(page, 'Tokyo Spring Getaway').click();
  await expectCurrentTrip(page, 'Tokyo Spring Getaway');

  
});