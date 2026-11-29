const API_URL = 'http://localhost:3001';

export function getToken() {
    return localStorage.getItem('token');
}

export function setToken(token) {
    localStorage.setItem('token', token);
}

export function clearToken() {
    localStorage.removeItem('token');
}

// works like fetch, but adds the token and handles expired sessions
export async function apiFetch(path, options = {}) {
    const res = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
            Authorization: `Bearer ${getToken()}`,
        },
    });

    if (res.status === 401) {
        clearToken();
        window.location.reload(); // app starts with no token on login page
    }
    return res;
}