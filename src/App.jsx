import React, {useState} from "react";
import Login from "./pages/Login"
import Dashboard from "./pages/Dashboard";
import Signup from "./pages/Signup";
import { getToken, setToken, clearToken } from './api';

export default function App(){
    const [currentPage, setCurrentPage] = useState(
        getToken() ? "dashboard" : "login"
    );
    
    // shown on the login page right after logging out
    const [logoutMessage, setLogoutMessage] = useState('');

    function handleLogin(token) {
        setToken(token);
    }

    function handleLogout() {
        clearToken();
        setLogoutMessage('You have been logged out.');
        setCurrentPage("login");
    }

    // moving to another page (signing up, or logging back in) clears the logout message
    function navigatePage(page) {
        setLogoutMessage('');
        setCurrentPage(page);
    }

    return(
        <>
            {(currentPage === "login") &&
                <Login navigatePage={navigatePage} onLogin={handleLogin} notice={logoutMessage} />
            }

            {(currentPage === "dashboard") &&
                <Dashboard onLogout={handleLogout} />
            }

            {(currentPage === "signup") &&
                <Signup navigatePage={navigatePage} />
            }
        </>
    );
}