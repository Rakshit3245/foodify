import { API_BASE_URL } from '../../apiBase';
import React, { useState, useEffect } from 'react';

const Location = ({ addressData, handleInputChange, handleAddLocation }) => {
  const [locations, setLocations] = useState([]);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState(false);
  const [newLocation, setNewLocation] = useState({
    address: '',
    country: '',
    state: '',
    city: '',
    pincode: ''
  });

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const accessToken = localStorage.getItem('access_token');
        if (!accessToken) {
          throw new Error('Access token not found');
        }

        const response = await fetch(`${API_BASE_URL}/api/user/addresses/`, {
          headers: {
            Authorization: `Bearer ${accessToken}`
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch locations');
        }

        const locationsData = await response.json();
        // Sort the locations based on their id
        locationsData.sort((a, b) => a.id - b.id);
        setLocations(locationsData);
      } catch (error) {
        setFeedback(error.message || 'Unable to load saved addresses.');
        setFeedbackError(true);
      }
    };

    fetchLocations();
  }, []);

  const handleDeleteLocation = async (id) => {
    try {
      const accessToken = localStorage.getItem('access_token');
      if (!accessToken) {
        throw new Error('Access token not found');
      }

      const response = await fetch(`${API_BASE_URL}/api/user/addresses/delete/${id}/`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to delete location');
      }

      // Remove the deleted location from the UI
      setLocations(locations.filter(location => location.id !== id));

      // If the deleted location was selected, clear the selectedLocation state
      if (selectedLocation && selectedLocation.id === id) {
        setSelectedLocation(null);
      }
      setFeedback('Address deleted.');
      setFeedbackError(false);
    } catch (error) {
      setFeedback(error.message || 'Unable to delete address.');
      setFeedbackError(true);
    }
  };

  const handleSelectLocation = (location) => {
    setSelectedLocation(location);
    // Update newLocation with selected location data
    setNewLocation({
      address: location.address,
      country: location.country,
      state: location.state,
      city: location.city,
      pincode: location.pincode
    });
  };

  const handleChangeNewLocation = (e) => {
    setNewLocation({ ...newLocation, [e.target.name]: e.target.value });
  };

  const handlePostNewLocation = async () => {
    try {
      const accessToken = localStorage.getItem('access_token');
      if (!accessToken) {
        throw new Error('Access token not found');
      }

      const emptyFields = [];
      for (const [key, value] of Object.entries(newLocation)) {
        if (value.trim() === '') {
          emptyFields.push(key);
        }
      }

      if (emptyFields.length > 0) {
        setFeedback(`Please complete: ${emptyFields.join(', ')}.`);
        setFeedbackError(true);
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/user/addresses/create/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`
        },
        body: JSON.stringify(newLocation)
      });

      if (!response.ok) {
        throw new Error('Failed to add location');
      }

      const addedLocation = await response.json();
      setLocations([...locations, addedLocation]);
      setFeedback('Address added successfully.');
      setFeedbackError(false);
      setNewLocation({
        address: '',
        country: '',
        state: '',
        city: '',
        pincode: ''
      });
    } catch (error) {
      setFeedback(error.message || 'Unable to add address.');
      setFeedbackError(true);
    }
  };

  const handleUpdateLocation = async () => {
    try {
      const accessToken = localStorage.getItem('access_token');
      if (!accessToken) {
        throw new Error('Access token not found');
      }

      const emptyFields = [];
      for (const [key, value] of Object.entries(newLocation)) {
        if (value.trim() === '') {
          emptyFields.push(key);
        }
      }

      if (emptyFields.length > 0) {
        setFeedback(`Please complete: ${emptyFields.join(', ')}.`);
        setFeedbackError(true);
        return;
      }
      if (!selectedLocation) {
        setFeedback('Select a saved address before updating it.');
        setFeedbackError(true);
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/user/addresses/update/${selectedLocation.id}/`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`
        },
        body: JSON.stringify(newLocation)
      });

      if (!response.ok) {
        throw new Error('Failed to update location');
      }

      // Update location in the UI
      const updatedLocation = await response.json();
      const updatedLocations = locations.map(location =>
        location.id === selectedLocation.id ? updatedLocation : location
      );
      setLocations(updatedLocations);
      setSelectedLocation(updatedLocation);
      setFeedback('Address updated successfully.');
      setFeedbackError(false);
    } catch (error) {
      setFeedback(error.message || 'Unable to update address.');
      setFeedbackError(true);
    }
  };

  return (
    <div className='loc'>
      <h2>Delivery addresses</h2>
      <p>Add a delivery address, or select a saved address to edit it.</p>
      {feedback && <p role={feedbackError ? 'alert' : 'status'} className={feedbackError ? 'profile_feedback error' : 'profile_feedback'}>{feedback}</p>}
       <div className='location p_box'>
        <label htmlFor="saved-address">Address</label>
        <textarea id="saved-address" name="address" value={newLocation.address} onChange={handleChangeNewLocation} required></textarea>

        <label htmlFor="saved-country">Country</label>
        <input id="saved-country" type="text" name="country" value={newLocation.country} onChange={handleChangeNewLocation} required></input>

        <label htmlFor="saved-state">State</label>
        <input id="saved-state" type="text" name="state" value={newLocation.state} onChange={handleChangeNewLocation} required></input>

        <label htmlFor="saved-city">City</label>
        <input id="saved-city" type="text" name="city" value={newLocation.city} onChange={handleChangeNewLocation} required></input>

        <label htmlFor="saved-pincode">Pincode</label>
        <input id="saved-pincode" type="text" inputMode="numeric" name="pincode" value={newLocation.pincode} onChange={handleChangeNewLocation} required></input>
        <button type="button" onClick={handlePostNewLocation}>Add Location</button>
        <button type="button" onClick={handleUpdateLocation} disabled={!selectedLocation}>Update</button>
      </div>
      <div className='location_list'>
        {locations.map(location => (
          <div key={location.id} className='address'>
            <input 
              type="radio" 
              className='input-radio' 
              id={location.id} 
              aria-label={`Select delivery address: ${location.address}, ${location.city} ${location.pincode}`}
              name="Address" 
              value={location.id} 
              checked={selectedLocation?.id === location.id}
              onChange={() => handleSelectLocation(location)}
            />
            <div className='location_list1'>
              <label htmlFor={String(location.id)}><b>Address: </b>{location.address}</label><br />
              <label><b>Country: </b>{location.country}</label><br />
              <label><b>State: </b>{location.state}</label><br />
              <label><b>City: </b>{location.city}</label><br />
              <label><b>Pincode: </b>{location.pincode}</label><br />
            </div>
            <button aria-label={`Delete delivery address: ${location.address}`} onClick={() => handleDeleteLocation(location.id)}>
              <i className="fa-solid fa-trash"></i>
            </button>
          </div>
        ))}
      </div>

     
    </div>
  );
};

export default Location;
