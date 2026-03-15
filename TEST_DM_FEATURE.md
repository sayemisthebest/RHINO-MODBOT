# DM Feature Testing Guide

## Setup Requirements
1. Ensure `.env` file has:
   - `DISCORD_TOKEN=your_bot_token`
   - `CLIENT_ID=your_client_id`
   - `GUILD_ID=your_guild_id` (optional, for guild-scope testing)

2. Deploy commands:
   ```bash
   npm run deploy
   ```

3. Start the bot:
   ```bash
   npm start
   ```

## Test Cases

### Test 1: Single DM without Media
**Command:**
```
/dmuser single @username message:"Hello, this is a test message!"
```

**Expected Result:**
- ✅ Shows "Sending DM" progress bar
- ✅ User receives DM with text message
- ✅ Bot responds with `✅ DM sent to **username**`
- ✅ Response is ephemeral (only visible to command user)

---

### Test 2: Single DM with Media
**Command:**
```
/dmuser single @username message:"Check this out!" file:[image.png]
```

**Expected Result:**
- ✅ Shows "Sending DM" progress bar
- ✅ User receives DM with text message AND attached file
- ✅ Bot responds with `✅ DM sent to **username** with file`
- ✅ Response is ephemeral

---

### Test 3: Bulk DM without Media
**Command:**
```
/dmuser bulk message:"Bulk message test!"
```

**File Upload (users.txt):**
```
# This is a comment, ignored
username1
username2
123456789012345678
```

**Expected Result:**
- ✅ Bot prompts for `.txt` file with 2-minute timeout
- ✅ User uploads `users.txt` in the same channel
- ✅ Bot processes file and sends DMs to all users
- ✅ Bot responds with:
  ```
  Done. Sent DMs to **3** user(s).
  Not found: 0
  Failed (DMs disabled): 0
  ```
- ✅ Original user message is deleted (if bot has manage messages permission)
- ✅ Bot response auto-deletes after 15 seconds

---

### Test 4: Bulk DM with Media Files
**Command:**
```
/dmuser bulk message:"Here's important info and files!"
```

**Message Upload:**
- `users.txt` (with usernames/IDs)
- `document.pdf`
- `image.png`

**Expected Result:**
- ✅ Bot prompts for `.txt` file with optional media files
- ✅ User uploads all 3 files in same message
- ✅ Bot parses `users.txt` for user list
- ✅ Bot sends message + both media files to each user
- ✅ Bot responds with:
  ```
  Done. Sent DMs to **X** user(s) with **2** file(s).
  Not found: X
  Failed (DMs disabled): X
  ```

---

### Test 5: Bulk DM with Not Found Users
**Command:**
```
/dmuser bulk message:"Testing not found"
```

**File Upload (users.txt):**
```
validuser
invaliduser999
anothervaliduser
```

**Expected Result:**
- ✅ Bot sends DMs to valid users
- ✅ Skips invalid usernames
- ✅ Bot responds with:
  ```
  Done. Sent DMs to **2** user(s).
  Not found: 1
  Failed (DMs disabled): 0
  ```

---

### Test 6: Bulk DM with DM Disabled Users
**Command:**
```
/dmuser bulk message:"Test"
```

**Expected Result:**
- ✅ Bot attempts to send to user with DMs disabled
- ✅ Catches the error gracefully
- ✅ Counts failed user in response:
  ```
  Done. Sent DMs to **X** user(s).
  Not found: 0
  Failed (DMs disabled): 1
  ```

---

### Test 7: Permission Check
**Non-Admin User** runs:
```
/dmuser single @user message:"test"
```

**Expected Result:**
- ✅ Discord automatically prevents command execution
- ✅ Error: "You do not have permission to use this command"

---

### Test 8: Bulk DM Timeout
**Command:**
```
/dmuser bulk message:"Test timeout"
```

**Wait 2+ minutes** without uploading file

**Expected Result:**
- ✅ Bot times out pending operation
- ✅ Next file upload doesn't trigger bulk DM
- ✅ User sees message on next attempt: `❌ Bulk DM request expired. Please try again.`

---

### Test 9: File Format Validation
**Command:**
```
/dmuser bulk message:"Test"
```

**Upload:** `not_a_txt_file.docx`

**Expected Result:**
- ✅ Bot ignores the file (looking specifically for `.txt`)
- ✅ No error, waits for correct file type

---

### Test 10: Help Command
**Command:**
```
/help
```

**Expected Result:**
- ✅ Shows "Direct Messages" section with:
  ```
  /dmuser single user:@user message:<text> [file:attachment]
  /dmuser bulk message:<text> (upload .txt with usernames/IDs, optionally attach media files)
  ```

---

## Edge Cases

### Admin Testing
- Run `/dmuser` as guild admin → should work ✅
- Run `/dmuser` as non-admin → should fail ✅

### User Resolution
- By username: `john` ✅
- By username + discriminator: `john#1234` ✅
- By user ID: `123456789012345678` ✅
- Invalid username: should be marked "Not found" ✅

### Media Types Supported
- ✅ Images (PNG, JPG, GIF, WebP)
- ✅ Documents (PDF, DOCX, TXT)
- ✅ Video (MP4, WebM)
- ✅ Audio (MP3, WAV, OGG)
- ✅ Archives (ZIP, RAR)
- ✅ Any file type Discord supports

### Error Handling
- ✅ User has DMs disabled → counted in "Failed"
- ✅ User deleted/not in server → counted in "Not found"
- ✅ File download fails → bot notifies and stops
- ✅ Network error → graceful error message

---

## Verification Checklist

Before marking as complete, verify:

- [ ] Single DM text works
- [ ] Single DM with media works
- [ ] Bulk DM parses users.txt correctly
- [ ] Bulk DM with media sends files
- [ ] Not found users are tracked
- [ ] DM disabled users are tracked as failed
- [ ] Permissions are enforced (admin only)
- [ ] Timeout works after 2 minutes
- [ ] Help command shows DM info
- [ ] Bot responds with correct counts
- [ ] File attachments download correctly
- [ ] Messages are sent to correct users
- [ ] Ephemeral responses are only visible to command user
- [ ] Auto-delete works for bulk responses

---

## Troubleshooting

### Bot doesn't respond to `/dmuser` command
- [ ] Run `npm run deploy` to register the command
- [ ] Wait up to 1 hour for global commands to propagate
- [ ] If using guild scope, verify `GUILD_ID` in .env
- [ ] Check bot has "Send Messages" permission

### Single DM fails with "DMs disabled"
- [ ] This is expected behavior if target user has DMs off
- [ ] Test with a user who accepts DMs

### Bulk DM doesn't read the file
- [ ] Ensure file is named with `.txt` extension
- [ ] File must be uploaded in the same message as comment
- [ ] Check file encoding is UTF-8

### Media files don't send
- [ ] Ensure files are uploaded in same message as users.txt
- [ ] Only non-.txt files are sent (users.txt is just for parsing)
- [ ] Files must be under Discord's size limits
