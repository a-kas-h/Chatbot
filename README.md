# Chatbot with Firebase OAuth and PostgreSQL (Spring Boot + JPA)

This chatbot application uses Firebase OAuth for authentication, Spring Boot for the backend, JPA for database operations, and stores user data in PostgreSQL.

## Technology Stack

### Backend
- **Spring Boot 3.2.2** - Web framework
- **Spring Data JPA** - Database ORM
- **Spring Security** - Authentication & authorization
- **PostgreSQL** - Database
- **Firebase Admin SDK** - Token verification
- **Google GenAI** - AI chat responses

### Frontend
- **React 19** + **Vite**
- **Firebase SDK** - Client-side authentication
- **Tailwind CSS** - Styling

## Prerequisites

- **Java 17+**
- **Maven 3.6+**
- **Node.js 18+** and npm
- **PostgreSQL 14+**
- **Firebase Project** with Google Authentication enabled

## Setup Instructions

### 1. Firebase Setup

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project or select an existing one
3. **Enable Google Authentication:**
   - Navigate to Authentication > Sign-in method
   - Enable the Google provider
4. **Get Web App Configuration:**
   - Go to Project Settings > Your Apps
   - Add a web app if you haven't already
   - Copy the Firebase config object
5. **Download Service Account:**
   - Go to Project Settings > Service Accounts
   - Click "Generate new private key"
   - Save the JSON file as `backend/firebase-service-account.json`

### 2. PostgreSQL Setup

1. **Create the database:**
```sql
CREATE DATABASE chatbot;
```

2. **The users table will be created automatically** by Spring Boot JPA when you start the application:
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY,
    created_at TIMESTAMP DEFAULT NOW()
);
```

### 3. Backend Setup (Spring Boot)

1. **Navigate to the backend directory:**
```bash
cd backend
```

2. **Place your Firebase service account JSON:**
   - Save the file as `firebase-service-account.json` in the `backend` directory
   - Or update the path in `application.properties`

3. **Configure database connection:**
   
   **Option A: Using environment variables (recommended)**
   ```bash
   # Windows PowerShell
   $env:DATABASE_URL="jdbc:postgresql://localhost:5432/chatbot"
   $env:DATABASE_USER="postgres"
   $env:DATABASE_PASSWORD="your_password"
   $env:FIREBASE_SERVICE_ACCOUNT="firebase-service-account.json"
   ```
   
   **Option B: Edit `application.properties`** (not recommended for production)
   ```properties
   spring.datasource.url=jdbc:postgresql://localhost:5432/chatbot
   spring.datasource.username=postgres
   spring.datasource.password=your_password
   firebase.service-account-path=firebase-service-account.json
   ```

4. **Build and run:**
   ```bash
   mvn clean install
   mvn spring-boot:run
   ```

   The server will start on `http://localhost:8080`

### 4. Frontend Setup

1. **Navigate to the frontend directory:**
```bash
cd frontend
```

2. **Create `.env` file from the example:**
```bash
cp .env.example .env
```

3. **Add your Firebase config to `.env`:**
```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

4. **Install dependencies:**
```bash
npm install
```

5. **Start the development server:**
```bash
npm run dev
```

The frontend will be available at `http://localhost:5173`

## Architecture

### Authentication Flow

1. User signs in with Google via Firebase on the frontend
2. Firebase returns an ID token
3. Frontend includes the token in the `Authorization` header for all API requests
4. Spring Security filter intercepts requests and verifies the token with Firebase Admin SDK
5. The `UserService` creates or retrieves the user from PostgreSQL (using Firebase UID as the user ID)
6. The authenticated request proceeds to the controller

### Database Schema

**users table:**
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY,           -- Firebase user UID
    created_at TIMESTAMP DEFAULT NOW()
);
```

### API Endpoints

**POST /api/chat**
- **Authentication:** Required (Bearer token)
- **Request Body:** Plain text message
- **Response:** 
  - Streaming: `text/event-stream` (if Accept header includes it)
  - Non-streaming: `application/json` with `{"reply": "..."}`

**Example Request:**
```bash
curl -X POST http://localhost:8080/api/chat \
  -H "Authorization: Bearer <firebase-id-token>" \
  -H "Content-Type: text/plain" \
  -H "Accept: text/event-stream" \
  -d "Hello, how are you?"
```

## Project Structure

```
backend/
├── src/main/java/backend/
│   ├── ChatbotApplication.java          # Spring Boot main class
│   ├── config/
│   │   └── SecurityConfig.java          # Spring Security configuration
│   ├── controller/
│   │   └── ChatController.java          # REST API endpoints
│   ├── entity/
│   │   └── User.java                    # JPA entity
│   ├── repository/
│   │   └── UserRepository.java          # JPA repository
│   ├── security/
│   │   └── FirebaseAuthenticationFilter.java  # Custom filter
│   └── service/
│       ├── FirebaseAuthService.java     # Firebase token verification
│       └── UserService.java             # User business logic
├── src/main/resources/
│   └── application.properties           # Spring Boot configuration
└── pom.xml                              # Maven dependencies

frontend/
├── src/
│   ├── components/
│   │   ├── LoginPage.jsx                # Google sign-in UI
│   │   ├── UserMenu.jsx                 # User profile & sign out
│   │   └── DeleteConfirmationModal.jsx
│   ├── hooks/
│   │   └── useAuth.js                   # Authentication hook
│   ├── firebase.js                      # Firebase configuration
│   └── App.jsx                          # Main application
└── package.json
```

## Key Features

✅ **Firebase OAuth** - Secure Google authentication  
✅ **Spring Security** - Token-based authentication  
✅ **JPA/Hibernate** - Automatic schema management  
✅ **Connection Pooling** - PostgreSQL connection pooling via HikariCP  
✅ **Streaming Responses** - Server-Sent Events (SSE) support  
✅ **Response Caching** - In-memory caching with TTL  
✅ **Rate Limiting** - Semaphore-based concurrent request limiting  
✅ **CORS Configuration** - Configured for local development  

## Development

### Running in Development

**Backend:**
```bash
cd backend
mvn spring-boot:run
```

**Frontend:**
```bash
cd frontend
npm run dev
```

### Building for Production

**Backend:**
```bash
cd backend
mvn clean package
java -jar target/chatbot-backend-1.0-SNAPSHOT.jar
```

**Frontend:**
```bash
cd frontend
npm run build
# Serve the dist/ folder with a static file server
```

## Troubleshooting

### "Failed to initialize Firebase" error
- Verify the service account JSON file path is correct
- Check that the file has valid JSON syntax
- Ensure the file has proper read permissions

### "Authentication failed" error
- Verify the Firebase token is being sent with the `Bearer` prefix
- Check that the Firebase project ID matches between frontend and backend
- Ensure the service account has the necessary permissions

### Database connection errors
- Verify PostgreSQL is running: `pg_isready`
- Check database credentials in environment variables or application.properties
- Ensure the database exists: `CREATE DATABASE chatbot;`
- Check if the PostgreSQL port (5432) is accessible

### CORS errors
- Ensure frontend is running on `http://localhost:5173`
- If using a different port, update `cors.allowed-origins` in `application.properties`

### Port already in use
- **Backend (8080):** Change `server.port` in `application.properties`
- **Frontend (5173):** Vite will automatically try the next available port

## Environment Variables Reference

### Backend
| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL JDBC URL | `jdbc:postgresql://localhost:5432/chatbot` |
| `DATABASE_USER` | PostgreSQL username | `postgres` |
| `DATABASE_PASSWORD` | PostgreSQL password | `postgres` |
| `FIREBASE_SERVICE_ACCOUNT` | Path to Firebase service account JSON | `firebase-service-account.json` |

### Frontend
| Variable | Description |
|----------|-------------|
| `VITE_FIREBASE_API_KEY` | Firebase API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase app ID |

## License

This project is for educational purposes.
