import { API_BASE_URL } from '../../apiBase';
import React, { useState, useEffect, useCallback } from "react";
import FoodForm from "../AdminMenuItem/FoodItemForm";
import "./AdminMenu.css";
import axios from "axios";

const AdminMenu = () => {
  const [showForm, setShowForm] = useState(false);
  const [foodItems, setFoodItems] = useState([]);
  const [editingItem, setEditingItem] = useState(null);
  const accessToken = localStorage.getItem("access_token");

  const fetchFoodItems = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/food/menu/`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!response.ok) {
        throw new Error("Failed to fetch food items");
      }
      const data = await response.json();
      setFoodItems(data);
    } catch (error) {
      console.error("Error fetching food items:", error);
    }
  }, [accessToken]);

  useEffect(() => {
    fetchFoodItems();
  }, [fetchFoodItems]);

  const toggleForm = () => {
    setShowForm(!showForm);
    setEditingItem(null);
  };

  // const addFoodItem = async (foodItem) => {
  //   console.log(foodItem)
  //   try {
  //     const response = await fetch(`${API_BASE_URL}/food/menu/create/`, {
  //       method: "POST",
  //       headers: {
  //         Authorization: `Bearer ${accessToken}`,
  //         "Content-Type": "application/json",
  //       },
  //       body: JSON.stringify(foodItem),
  //     });

  //     if (!response.ok) {
  //       throw new Error("Failed to add food item");
  //     }

  //     const data = await response.json();
  //     setFoodItems([...foodItems, data]);
  //     toggleForm();
  //     console.log(foodItem)
  //   } catch (error) {
  //     console.error("Error adding food item:", error);
  //   }
  // };

  const addFoodItem = async (formData) => {
    console.log(formData)

    // Update addFoodItem to accept formData
    const access_token = localStorage.getItem("access_token");
    try {
      const response = await axios.post(
        `${API_BASE_URL}/food/menu/create/`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${access_token}`,
          },
        }
      );
      fetchFoodItems(); // Refresh food items after addition
      toggleForm();
console.log(response);
    } catch (error) {
      console.error("Error adding food item:", error);
    }
  };

  const handleDelete = async (id) => {
    try {
      const response = await fetch(`${API_BASE_URL}/food/menu/${id}/`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!response.ok) {
        throw new Error("Failed to delete food item");
      }
      setFoodItems(foodItems.filter((item) => item.MenuID !== id));
    } catch (error) {
      console.error("Error deleting food item:", error);
    }
  };

  const handleEdit = (foodItem) => {
    setEditingItem(foodItem);
    setShowForm(true);
  };

  
  const updateFoodItem = async (formData) => {
    try {
      await axios.put(
        `${API_BASE_URL}/food/menu/update/${formData.get("MenuID")}/`,
        formData,
        { headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` } }
      );
      fetchFoodItems();
      toggleForm();
    } catch (error) {
      console.error("Error updating food item:", error);
    }
  };

  const handleserch = async () => {
    try {
      const searchValue = document
        .querySelector(".search-bar input")
        .value.trim();
      if (!searchValue) {
        // If search input is empty, fetch all food items
        fetchFoodItems();
        return;
      }
      const response = await fetch(
        `${API_BASE_URL}/food/food/search/${searchValue}/`
      );
      if (!response.ok) {
        throw new Error("Failed to search food items");
      }
      const data = await response.json();
      if (data.foods.length === 0) {
        // If no food items found, display an alert message
        alert("No food items found. Please check the spelling or name again.");
      } else {
        // If food items found, update the state with the search results
        setFoodItems(data.foods);
      }
    } catch (error) {
      console.error("Error searching food items:", error);
    }
  };

  return (
    <div className="Admin_menu">
      <header className="header">
        <div className="search-bar">
          <input type="text" aria-label="Search menu items" placeholder="Search Here" />
          <button onClick={handleserch}>Search</button>
        </div>
        <button className="food-button" onClick={toggleForm}>
          <i className="bx bx-plus"></i>{" "}
          {editingItem ? "Update Food" : "Add Food"}
        </button>
      </header>

      {showForm && (
        // <FoodForm
        //   addFoodItem={addFoodItem}
        //   updateFoodItem={updateFoodItem}
        //   editingItem={editingItem}
        //   setShowForm={setShowForm}
        // />
        <FoodForm
        addFoodItem={addFoodItem}
        updateFoodItem={updateFoodItem}
        editingItem={editingItem}
        setShowForm={setShowForm}
        propcategory="Home"
        />
      )}

      <div className="table_back">
        <table className="food-table">
          <thead>
            <tr>
              <th>No.</th>
              <th>Image</th>
              <th>Name</th>
              <th>Description</th>
              <th>Price</th>
              <th>Discount</th>
              <th>Action</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {foodItems
              .filter((foodItem) => foodItem.CategoryName === "Home")
              .map((foodItem, index) => (
                <tr key={foodItem.MenuID}>
                  <td>{index + 1}</td>
                  <td>
                    <img
                      src={`https://res.cloudinary.com/drnj3k06u/${foodItem.image}`}
                      alt="Food"
                      style={{ width: "100px", height: "100px" }}
                    />
                  </td>
                  <td>{foodItem.foodname}</td>
                  <td>{foodItem.Description}</td>
                  <td>{foodItem.Price}</td>
                  <td>{foodItem.Discount}</td>
                  <td>
                    <button onClick={() => handleEdit(foodItem)}>Edit</button>
                    <button onClick={() => handleDelete(foodItem.MenuID)}>
                      Delete
                    </button>
                  </td>
                  <td>{new Date(foodItem.CreatedAt).toLocaleString()}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminMenu;
