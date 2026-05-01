# CricDive - Smart Cricket Scoring & Analytics

CricDive is a web-based cricket scoring and analytics platform built to make cricket management smarter for grassroots teams and tournaments.

## Features

✅ **Live Scoring** - Real-time match scoring with detailed commentary
✅ **Player Management** - Create and manage player profiles
✅ **Team Management** - Organize teams and manage squads
✅ **Match History** - Track all matches with comprehensive statistics
✅ **Tournament Support** - Create and manage tournaments with multiple formats
✅ **Analytics** - Detailed performance analytics and statistics
✅ **Cloud Storage** - Firebase integration for cloud backup
✅ **Authentication** - Secure email/password authentication

## Tech Stack

- **Frontend**: HTML, CSS, JavaScript
- **Backend**: Firebase (Authentication & Firestore Database)
- **Hosting**: Can be deployed on Firebase Hosting, Vercel, or any static hosting

## Getting Started

### Prerequisites
- Modern web browser (Chrome, Firefox, Safari, Edge)
- Internet connection (required for Firebase services)

### Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/cricdive.git
cd cricdive
```

2. Open `index (1).html` in your browser:
   - Using Live Server (VS Code extension):
     - Install "Live Server" extension
     - Right-click on `index (1).html`
     - Select "Open with Live Server"
   
   - Or using Python's built-in server:
   ```bash
   python -m http.server 8000
   # Then open: http://localhost:8000/index%20(1).html
   ```

### Firebase Setup

1. Create a Firebase project at [firebase.google.com](https://firebase.google.com)
2. Enable Authentication (Email/Password)
3. Create a Firestore Database (start in test mode for development)
4. Update your Firebase config in `app.js` with your credentials

## Project Structure

```
cricdive/
├── index (1).html      # Main HTML file
├── app.js              # Core application logic
├── data.js             # Data management (localStorage & Firestore)
├── scoring.js          # Live scoring functionality
├── stats.js            # Statistics calculations
├── analytics.js        # Analytics and reporting
├── tournament.js       # Tournament management
├── styles.css          # Styling
├── .gitignore          # Git ignore rules
└── README.md           # This file
```

## Usage

### Register & Login
1. Click "Register" to create a new account
2. Enter your email, password, and name
3. Select your role (Batsman, Bowler, etc.)
4. Create your account

### Create a Team
1. Go to "Teams" section
2. Click "Create Team"
3. Add players from available pool
4. Save your team

### Start a Match
1. Go to "Live Scoring"
2. Click "Start Match"
3. Select teams and players
4. Begin scoring in real-time

### View Analytics
1. Go to "Analytics" section
2. View player and match statistics
3. Track performance trends

## Contributing

Contributions are welcome! Feel free to:
- Report bugs
- Suggest features
- Submit pull requests

## License

This project is open source and available under the MIT License.

## Contact

For questions or support, please open an issue on GitHub or contact the development team.

---

**Built with ❤️ for grassroots cricket**
