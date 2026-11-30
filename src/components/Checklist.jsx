import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import './Checklist.css';

export default function Checklist({ tripId }) {
  const [items, setItems] = useState([]);
  const [newItemText, setNewItemText] = useState('');

  // every route for this trip's checklist starts with this
  const checklistUrl = `/trips/${tripId}/checklist`;

  // load the checklist of the trip that is selected (change when selected trip changes)
  useEffect(() => {
    apiFetch(checklistUrl)
      .then((res) => {
        if (!res.ok) { throw new Error(`Request failed with status ${res.status}`); }
        return res.json();
      })
      .then((data) => setItems(data))
      .catch((err) => {
        // show an empty list instead of storing { error } (which would crash .map())
        console.error(err);
        setItems([]);
      });
  }, [checklistUrl]);

  // adds new item to the bottom of list
  async function addItem(e) {
    e.preventDefault();
    if (newItemText.trim() === '') { return; }

    const res = await apiFetch(checklistUrl, {
      method: 'POST',
      body: JSON.stringify({ text: newItemText }),
    });
    if (!res.ok) { console.error(`Request failed with status ${res.status}`); return; }

    const saved = await res.json();
    setItems(list => [...list, saved]);
    setNewItemText('');
  }

  // checks or unchecks item
  async function toggleItem(item) {
    const res = await apiFetch(`${checklistUrl}/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({ done: !item.done }),
    });
    if (!res.ok) { console.error(`Request failed with status ${res.status}`); return; }

    const updated = await res.json();
    setItems(list => list.map(i => i.id === updated.id ? updated : i));
  }

  // removes item from list
  async function deleteItem(item) {
    const res = await apiFetch(`${checklistUrl}/${item.id}`, { method: 'DELETE' });
    if (!res.ok) { console.error(`Request failed with status ${res.status}`); return; }

    setItems(list => list.filter(i => i.id !== item.id));
  }

  return (
    <div className="checklist">
      <h3 className="checklist-title">Checklist</h3>

      <form className="checklist-form" onSubmit={addItem}>
        <input
          type="text"
          className="checklist-input"
          placeholder="Add something to do..."
          aria-label="New checklist item"
          value={newItemText}
          onChange={(e) => setNewItemText(e.target.value)}
        />
        <button type="submit" className="checklist-add">add</button>
      </form>

      {items.length === 0 && <p className="checklist-empty">Nothing on the checklist yet</p>}

      <ul className="checklist-list">
        {items.map((item) => (
          <li key={item.id} className="checklist-item">
            {/* [GENAI USE]
            [prompt]: I had the checklist showing each item's text, but I didn't know how to
            make the checkbox show whether an item was done or not, so I asked Claude.

            [response]: Claude told me to use checked={item.done} for the checkbox and
            onChange to handle when the user clicks on it.

            [reflection]: This is pretty similar to the controlled inputs we learned about,
            but it uses checked instead of value. When the user clicks on the checkbox,
            toggleItem just sends the opposite of item.done to the backend and updates the list.
            */}
            <label className="checklist-label">
              <input type="checkbox" checked={item.done} onChange={() => toggleItem(item)} />
              <span className={item.done ? 'checklist-text done' : 'checklist-text'}>{item.text}</span>
            </label>
            <button className="checklist-delete" aria-label={`Delete ${item.text}`} onClick={() => deleteItem(item)}>×</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
