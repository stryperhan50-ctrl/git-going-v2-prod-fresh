# GitGoing Test Scenarios 🧪

This folder contains mock projects and files to validte GitGoing's conflict detection capabilities without needing full external environments.

## 1. Unity Conflict Test 🎮
**Location**: `unity_project/Assets/Prefabs/BrokenHero.prefab`
- **What to do**: Open this file in VS Code.
- **Expected Result**: 
    - GitGoing detects it as a Unity Project (due to `ProjectSettings/ProjectVersion.txt`).
    - AI analyzes the YAML structure.
    - Reports "Broken Component Reference" (fileID: 999999) and Merge Conflict markers.

## 2. SQL Integrity Test 🛡️
**Location**: `sql_conflicts/schema_drift_test.sql`
- **What to do**: Open this file.
- **Expected Result**:
    - Click "🛡️ DB Integrity" (or "Trigger Analysis").
    - Reports:
        - "Destructive Column Change" (subscription_tier).
        - "Dropping active column" (last_login_ip).
        - "Table collision" (notifications already exists).
