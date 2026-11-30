import React, {useState} from "react";
import Login from "./pages/Login"
import Dashboard from "./pages/Dashboard";
import Signup from "./pages/Signup";
import { getToken, setToken, clearToken } from './api';

export default function App(){
    const [currentPage, setCurrentPage] = useState(
        getToken() ? "dashboard" : "login"
    );
    
    function handleLogin(token) {
        setToken(token);
    }

    function handleLogout() {
        clearToken();
        setCurrentPage("login");
    }

    return(
        <>
            {(currentPage === "login") &&
                <Login navigatePage={setCurrentPage} onLogin={handleLogin} />
            }

            {(currentPage === "dashboard") &&
                <Dashboard onLogout={handleLogout} />
            }

            {(currentPage === "signup") &&
                <Signup navigatePage={setCurrentPage} />
            }
        </>
    );
}