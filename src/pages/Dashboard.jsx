import { useEffect, useState } from 'react';
import ManualEntryPopup from '../components/ManualEntryPopup';
import AIPopup from '../components/AIPopup';
import ConfirmPopup from '../components/ConfirmPopup';
import TripSidebar from '../components/TripSidebar';  
import SortItinerary from '../components/SortItinerary';
import Checklist from '../components/Checklist';
import { apiFetch } from '../api';

import {ActivityInfoDisplayCard, AccomodationInfoDisplayCard1, AccomodationInfoDisplayCard2, TransportInfoDisplayCard} from '../components/InfoDisplayCard'

import './Dashboard.css';
import '../components/TripSidebar.css'

export default function Dashboard({ onLogout }) {


  /* MANUAL ENTRY FUNCTIONALITY*/
  const [transportationPopupOpen, setTransportationPopupOpen] = useState(false);
  const transportationInputs = [
    { name: "type", label: "Mode of transport", options: ["Flight", "Train", "Bus", "Car", "Ferry", "Other"] },
    { name: "depart_location", label: "Departure Location" },
    { name: "arrive_location", label: "Arrival Location" },
    { name: "depart_date", label: "Departure Date" },
    { name: "depart_time", label: "Departure Time" },
    { name: "arrive_date", label: "Arrival Date" },
    { name: "arrive_time", label: "Arrival Time" },
    { name: "cost", label: "Cost" },
    { name: "confirmation", label: "Flight ID / Reference Number" },
  ];

  const [accommodationsPopupOpen, setAccommodationsPopupOpen] = useState(false);
  const accommodationsInputs = [
    { name: "name", label: "Place Name" },
    { name: "street_address", label: "Street Address" },
    { name: "address_line_2", label: "Address Line 2" },
    { name: "city", label: "City" },
    { name: "state_province", label: "State/Province" },
    { name: "zip_code", label: "Zip Code" },
    { name: "country", label: "Country" },
    { name: "check_in", label: "Check-in Date" },
    { name: "check_out", label: "Check-out Date" },
    { name: "cost", label: "Total Cost" },
    { name: "confirmation", label: "Confirmation Number"}
  ];

  const [activityPopupOpen, setActivityPopupOpen] = useState(false);
  const activityInputs = [
    { name: "name", label: "Activity Name" },
    { name: "location", label: "Location" },
    { name: "date", label: "Date" },
    { name: "start_time", label: "Start Time" },
    { name: "end_time", label: "End Time" },
    { name: "cost", label: "Cost" },
  ];

  const [AIPopupOpen, setAIPopupOpen] = useState(false);

  const [newTripPopupOpen, setNewTripPopupOpen] = useState(false);
  const tripInputs = [
    { name: "name", label: "Trip Name" },
    { name: "destination", label: "Destination" },
    { name: "start_date", label: "Start Date" },
    { name: "end_date", label: "End Date" },
  ];



  /* TRIP FILTER FUNCTIONALITY*/

  //shows which trip user has selected
  const [trips, setTrips] = useState([]);
  const [currentTripID, setCurrentTripID] = useState(null);

  /* SEARCH FUNCTIONALITY*/
  const [searchText, setSearchText] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');

  // load the user's trips when they log in or press enter when searching
  useEffect(() => {
    let path = '/trips';
    if (submittedSearch.trim() !== '') {
      // encodeURIComponent turns special characters (like spaces, & and #) into URL-safe text (found this online)
      path += `?search=${encodeURIComponent(submittedSearch.trim())}`;
    }

    apiFetch(path)
      .then((res) => {
        if (!res.ok) { throw new Error(`Request failed with status ${res.status}`); }
        return res.json();
      })
      .then((data) => {
        setTrips(data);
        // searching changes the trip list on the left, so decide which trip to show on the right:
        // if the trip being shown is still in the list, keep showing it
        // if it got filtered out, show the first trip in the new list (or nothing if there are no results)
        setCurrentTripID((prev) => {
          if (data.find(t => t.id === prev)) {
            return prev;
          }
          if (data.length > 0) {
            return data[0].id;
          }
          return null;
        });
      })
      .catch((err) => console.error(err));
  }, [submittedSearch]);

  const displayTrip = trips.find(t => t.id === currentTripID);

  function filterCurrentTrip(id){
    setCurrentTripID(id);
  }


  /* DISPLAY ENTRIES FUNCTIONALITY*/
  const [transportation, setTransportation] = useState([]);
  const [accommodations, setAccommodations] = useState([]);
  const [activities, setActivities] = useState([]);


  /* DELETE TRIP FUNCTIONALITY*/
  const [tripToDelete, setTripToDelete] = useState(null); // the trip the user is being asked to confirm deleting

  // deletes the trip on the server (its entries are deleted with it), then removes it from the sidebar
  async function deleteTrip(trip){
    const res = await apiFetch(`/trips/${trip.id}`, { method: 'DELETE' });
    if (!res.ok) { throw new Error(`Request failed with status ${res.status}`); }

    const remainingTrips = trips.filter(t => t.id !== trip.id);
    setTrips(remainingTrips);

    // if the open trip was the one deleted, open the first trip that's left
    // (if no trips are left, the entries effect below clears the old trip's entries)
    if (trip.id === currentTripID) {
      setCurrentTripID(remainingTrips[0]?.id ?? null);
    }
  }

  // load the current trip's entries whenever the selected trip changes
  useEffect(() => {
    // no trip selected (e.g. a search with no results), so don't keep showing the old trip's entries
    if (!currentTripID) {
      setTransportation([]);
      setAccommodations([]);
      setActivities([]);
      return;
    }

    // loads one category
    // on an error, show an empty list instead of storing { error } (which would crash .map())
    function loadEntries(table, setEntries) {
      apiFetch(`/trips/${currentTripID}/${table}`)
        .then((res) => {
          if (!res.ok) { throw new Error(`Request failed with status ${res.status}`); }
          return res.json();
        })
        .then((data) => setEntries(data))
        .catch((err) => {
          console.error(err);
          setEntries([]);
        });
    }

    loadEntries('transportation', setTransportation);
    loadEntries('accommodations', setAccommodations);
    loadEntries('activities', setActivities);
  }, [currentTripID]);

  

  /* EDIT TRIP FUNCTIONALITY*/
  const [editTripPopupOpen, setEditTripPopupOpen] = useState(false);

  // swap old trip for updated one so the sidebar and heading change right away
  function saveTripEdit(updated){
    setTrips(list => list.map(t => t.id === updated.id ? updated : t));
  }

  /* EDIT ENTRIES FUNCTIONALITY*/
  const [editing, setEditing] = useState(null); // which entry is being edited, e.g. { table: "activities", entry: {...} }

  const inputsByTable = {
    transportation: transportationInputs,
    accommodations: accommodationsInputs,
    activities: activityInputs,
  };

  // swap the old entry for the updated one so the card changes right away
  function saveEdit(updated){
    if (editing.table === "transportation") { setTransportation(list => list.map(e => e.id === updated.id ? updated : e)); }
    if (editing.table === "accommodations") { setAccommodations(list => list.map(e => e.id === updated.id ? updated : e)); }
    if (editing.table === "activities") { setActivities(list => list.map(e => e.id === updated.id ? updated : e)); }
  }


  /* DELETE ENTRIES FUNCTIONALITY*/
  const [deleting, setDeleting] = useState(null); // which entry the user is being asked to confirm deleting

  // deletes entry on the server, then removes its card from the list
  async function deleteEntry(){
    const res = await apiFetch(`/${deleting.table}/${deleting.entry.id}`, { method: 'DELETE' });
    if (!res.ok) { throw new Error(`Request failed with status ${res.status}`); }

    if (deleting.table === "transportation") { setTransportation(list => list.filter(e => e.id !== deleting.entry.id)); }
    if (deleting.table === "accommodations") { setAccommodations(list => list.filter(e => e.id !== deleting.entry.id)); }
    if (deleting.table === "activities") { setActivities(list => list.filter(e => e.id !== deleting.entry.id)); }
  }


  return (
    <div className="dashboard">

      <div className="sidebar">
        <button 
        name="new trip" 
        onClick={() => setNewTripPopupOpen(true)}
        className = "sidebar-new-trip"
        >
          + New Trip
        </button>
        <ManualEntryPopup
          isOpen={newTripPopupOpen}
          onClose={() => setNewTripPopupOpen(false)}
          title="New Trip Information"
          inputs={tripInputs}
          endpoint="/trips"
          onSaved={(trip) => { setTrips(t => [...t, trip]); setCurrentTripID(trip.id); }}
        />

        <form onSubmit={(e) => { e.preventDefault(); setSubmittedSearch(searchText); }}>
          <input
            type="text"
            className="sidebar-search"
            placeholder="Search trips, places, activities..."
            aria-label="Search trips"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </form>

        <TripSidebar trips={trips} selectTrip={filterCurrentTrip} onDelete={setTripToDelete}></TripSidebar>
        {trips.length === 0 && submittedSearch.trim() !== '' && (
          <p className="trip-empty">No trips match "{submittedSearch.trim()}"</p>
        )}
        <ConfirmPopup
          isOpen={tripToDelete !== null}
          onClose={() => setTripToDelete(null)}
          onConfirm={() => deleteTrip(tripToDelete)}
          title="Delete Trip?"
          message={`"${tripToDelete?.name}" and all of its transportation, accommodations, and activities will be permanently deleted.`}
        />
        <button className = "logout-button" onClick={onLogout}>log out</button>
      </div>

      <div style={{height:"3rem"}}></div>

      <div className="main-content">
        <h1 className = "title">Dashboard Page</h1>
        <h2 className = "subheader">Add Your Plans!</h2>

        {/* ADDING TRIP INFO ACTIVATION BAR */}
        <div className = "action-bar">
        <button name="transportation" className = "action-button" disabled={!currentTripID} onClick={() => setTransportationPopupOpen(true)}>Transportation</button>
        {/* [GENAI USE]
[prompt]: My search test kept failing and the failure snapshot showed new entries showing up
twice on the dashboard and I wasn’t sure why this was happening, so I asked Claude.

[response]: Claude explained that the entry was getting added to the list twice. The first time was when ti was saved and the second time was when the list reloaded. It suggested checking if an entry with the same id is already in the list before adding it with .find. 

[reflection]: I wouldn’t have noticed this bug until I saw it in the failure snapshot. Using .find ended up being really helpful because it looked through the list  for an entry with the same id, and if it finds one it keeps the list the same instead of adding it again. Since every entry has its own id from the database, this was an easy way to make sure each one only shows up once. Claude was really helpful in helping me debug because I definitely wouldn’t have known how to fix this bug myself. 
*/}
        {/* don’t add new entry if it's already on the list, so it doesn't show up twice */}
        <ManualEntryPopup
          isOpen={transportationPopupOpen}
          onClose={() => setTransportationPopupOpen(false)}
          title="Transportation Information"
          inputs={transportationInputs}
          endpoint={`/trips/${currentTripID}/transportation`}
          onSaved={(entry) => setTransportation(t => t.find(x => x.id === entry.id) ? t : [...t, entry])}
        />


        <button name="accommodations" className = "action-button" disabled={!currentTripID} onClick={() => setAccommodationsPopupOpen(true)}>Accommodations</button>
        <ManualEntryPopup
          isOpen={accommodationsPopupOpen}
          onClose={() => setAccommodationsPopupOpen(false)}
          title="Accommodations Information"
          inputs={accommodationsInputs}
          endpoint={`/trips/${currentTripID}/accommodations`}
          onSaved={(entry) => setAccommodations(a => a.find(x => x.id === entry.id) ? a : [...a, entry])}
        />

        <button name="activity" className = "action-button" disabled={!currentTripID} onClick={() => setActivityPopupOpen(true)}>Activity</button>
        <ManualEntryPopup
          isOpen={activityPopupOpen}
          onClose={() => setActivityPopupOpen(false)}
          title="Activity Information"
          inputs={activityInputs}
          endpoint={`/trips/${currentTripID}/activities`}
          onSaved={(entry) => setActivities(a => a.find(x => x.id === entry.id) ? a : [...a, entry])}
        />


        <button name="Personal Travel Agent" className = "action-button" disabled={!currentTripID} onClick={() => setAIPopupOpen(true)}>Personal Travel Agent</button>
        <AIPopup
          isOpen={AIPopupOpen}
          onClose={() => setAIPopupOpen(false)}
          extraData={{ trip: displayTrip }}
        />
        
        </div>

        <div style={{height:"2rem"}}></div>

        <h2 className='subheader'>{displayTrip?.name ?? "none selected"}</h2>
        <div className="action-bar">
          <button className="action-button" disabled={!currentTripID} onClick={() => setEditTripPopupOpen(true)}>edit trip</button>
        </div>

        {editTripPopupOpen && (
          <ManualEntryPopup
            isOpen={true}
            onClose={() => setEditTripPopupOpen(false)}
            title="Edit Trip"
            inputs={tripInputs}
            endpoint={`/trips/${currentTripID}`}
            method="PUT"
            // dates come back from the database like "2027-04-01T07:00:00.000Z", so only keep the date part
            initialValues={{
              ...displayTrip,
              start_date: displayTrip?.start_date?.slice(0, 10),
              end_date: displayTrip?.end_date?.slice(0, 10),
            }}
            onSaved={saveTripEdit}
          />
        )}
        <div style={{height:"2rem"}}></div>

        {currentTripID && <Checklist tripId={currentTripID} />}

      {/* DISPLAY TRIPS IN CHRONOLOGICAL ORDER */}
      <div className = "trip-list">
        <SortItinerary
          transportation={transportation}
          accommodations={accommodations}
          activities={activities}
          setEditing={setEditing}
          setDeleting={setDeleting}
        />
        <ConfirmPopup
          isOpen={deleting !== null}
          onClose={() => setDeleting(null)}
          onConfirm={deleteEntry}
          title="Delete Entry?"
          message="This will permanently delete this entry from your trip."
        />
      </div>

        {editing && (
          <ManualEntryPopup
            isOpen={true}
            onClose={() => setEditing(null)}
            title="Edit Entry"
            inputs={inputsByTable[editing.table]}
            endpoint={`/trips/${currentTripID}/${editing.table}/${editing.entry.id}`}
            method="PUT"
            initialValues={editing.entry}
            onSaved={saveEdit}
          />
        )}

        
      </div>

    </div>
  );
}