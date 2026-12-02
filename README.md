# Travel Planner
Travel Planner helps make planning your next trip simple and convenient! Organize transportation, accommodations, and activities arrangements into a neatly compiled itinerary; add task reminders to a checklist; and ask an AI personal travel agent for suggestions.

Created in UCLA CS 35L, Fall 2026.

**Contributors:**
- Anshika Chimbili
- Aansh Singh
- Audrey Doratan
- Brandon Hu
- Jessica Yep


# Prerequisites
- Git
- Docker Desktop
- Node.js LTS

# Initial cloning of repository
Clone this repository onto your local machine and open the directory. In terminal, run the following commands:
```
# Cloning the repository
git clone https://github.com/jadoratan/travel-planner

# Opening the directory
cd travel-planner
```

The following terminal commands should be run from within the `travel-planner` directory.


# Installing Docker
Install Docker Desktop from the [Docker site](https://docs.docker.com/get-docker/desktop/).


# Setting up the Postgres database with Docker
Ensure Docker Desktop is running on your local machine.

To create the Postgres container, run the following command:
```
docker compose up -d
```


# Installing Node.js and npm (Node Package Manager)
Visit the [Node.js Download Page](https://nodejs.org/en/download) and download the LTS installer for your operating system. Open the downloaded file and go through the setup wizard.

To verify that Node.js and npm (which comes with Node.js by default) were successfully installed, run the following commands:
```
node -v
npm -v
```
These commands should show the versions of Node.js and npm, respectively.


# Environment variables
In `travel-planner/server`, create `.env`:
```
cd server
touch .env
```

In a text editor of your choice, open `.env`.

## Using an Anthropic API key
Our app uses Anthropic's Claude as the model for the Personal Travel Agent feature.

After obtaining your own Anthropic API key, paste the following line into `.env`, replacing the placeholder with your key.
```
ANTHROPIC_API_KEY=<your_anthropic_api_key>
```

## LLM test stub
If you are unable to obtain an Anthropic API key, set `LLM_STUB` to `true` to view the Personal Travel Agent feature with a pre-set mock response.

Otherwise, set `LLM_STUB` to `false`.

## Creating a JSON Web Token secret
Generate a random string:
```
openssl rand -hex 32
```

Paste the following line into `.env`, replacing the placeholder with your random string. This acts as your secret for JSON Web Tokens.
```
JWT_SECRET=<random_string>
```

## Example .env
```
ANTHROPIC_API_KEY=<your_anthropic_api_key>
LLM_STUB=false
JWT_SECRET=<random_string>
```


# Running the app locally
## Live preview with Vite
Return to the root of the `travel-planner` directory, if you are not already there:
```
cd ..
```

Install the necessary dependencies for the project (listed in `package.json`):
```
npm install
```

Begin locally hosting the app:
```
npm run dev
```

The output will look like the following:
> travel-planner@0.0.0 dev<br>
> vite<br>
>
> 4:29:33 PM [vite] (client) Re-optimizing dependencies because vite config has changed<br>
>
>  VITE v8.3.5  ready in 291 ms<br>
>
>  ➜  Local:   http://localhost:5173/<br>
>  ➜  Network: use --host to expose<br>
>  ➜  press h + enter to show help<br>


In a new browser tab, copy and paste the local URL (beginning with localhost).

## Starting the server
In a new terminal window, navigate to `travel-planner/server`:
```
cd server
```

Install the necessary dependencies and start the server.
```
npm install
npm run dev
```

<br>
To begin using the app, sign up for an account, log in, and create your first trip. Happy planning!
<br>
<br>

# UML Diagrams
## Sequence Diagram
<img width="1376" height="768" alt="Sequence Diagram of Creating a New Trip for Travel Planner CS35L Project" src="https://github.com/user-attachments/assets/25cad89b-701b-4629-aa30-f8fa30aebd56" />




## Component Diagram
<img width="1376" height="768" alt="Component Diagram of Web App, Server, Claude API, and Database Components for Travel Planner CS35L Project" src="https://github.com/user-attachments/assets/3a0309c5-bb85-4d51-b41f-861cba296581" />



