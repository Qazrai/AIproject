# AIproject


(Prompt 1:

I want you to create a modern and visually appealing login page for my website.



First, inspect my existing project files and understand my current folder structure, existing CSS, fonts, and design choices.



Create the following files:

- login.html
- login.css

Requirements:

1. Create a centered login container that looks clean and professional.
2. Add a placeholder for my website logo at the top.
3. Add an email input field.
4. Add a password input field.
5. Add a "Remember Me" checkbox.
6. Add a "Forgot Password?" link.
7. Add a prominent "Log In" button.
8. Add a "Don't have an account? Sign Up" link underneath.
9. Include appropriate spacing, typography, borders, shadows, and hover effects.
10. Make the page responsive for desktop, tablet, and mobile devices.

Design instructions:

- Keep the design minimalistic and professional.
- Make sure all elements are properly aligned.
- Use CSS Flexbox or Grid where appropriate.
- Avoid unnecessary animations or excessive visual effects.
- Reuse my existing website styling if available.

Important:

- Do not modify unrelated files.
- Keep HTML and CSS separate.
- Do not implement Firebase or JavaScript functionality yet.
- Explain the code and the files you created.)

1. This creates the web design of the login page.

(Prompt: 2

Now I want you to add JavaScript functionality to my existing login page.



First, inspect my existing login.html and login.css. Do not recreate or unnecessarily overwrite my existing design.



Create a separate file called login.js.



Requirements:

1. Allow users to switch between Login and Sign Up forms without refreshing the page.
2. When switching to Sign Up, display:
   - Email address
   - Password
   - Confirm Password
   - Create Account button
3. When switching back to Login, display:
   - Email address
   - Password
   - Remember Me checkbox
   - Forgot Password link
   - Log In button
4. Add password visibility functionality using a small eye icon or button.
5. Validate that all required fields are filled in.
6. Check that the password and confirm password fields match.
7. Display error messages when the user enters invalid information.
8. Display appropriate success messages when validation passes.

Design requirements:

- Keep the existing visual design.
- Make transitions between Login and Sign Up smooth.
- Ensure the JavaScript works with both desktop and mobile layouts.

Important:

- Do not implement Firebase yet.
- Keep JavaScript separate from HTML and CSS.
- Use clear and understandable JavaScript.
- Explain how the event listeners and functions work.)

2. Switches between Login and Sign up

(Prompt: 3

Now I want you to integrate Firebase Authentication into my existing login and signup system.



First, inspect my existing login.html, login.css, and login.js. Preserve my existing design and functionality.



Requirements:

1. Set up Firebase Authentication using the Firebase JavaScript SDK.
2. Use Firebase email and password authentication.
3. Allow new users to register using their email and password.
4. Allow existing users to log in using their email and password.
5. Connect the Login button to Firebase sign-in functionality.
6. Connect the Create Account button to Firebase account creation functionality.
7. Implement Forgot Password functionality using Firebase password reset functionality.
8. Display appropriate Firebase authentication errors to the user.
9. Display loading feedback while Firebase processes authentication.
10. Prevent users from repeatedly submitting the form while authentication is processing.

Navigation:

- After successful registration, redirect users to index.html.
- After successful login, redirect users to index.html.

Security:

- Never store passwords manually.
- Do not put private credentials or secrets in the source code.
- If Firebase configuration is missing, create clearly marked placeholders and explain how I should configure them.
- Do not invent Firebase credentials.

Important:

- Do not unnecessarily modify unrelated files.
- Keep the existing login page design.
- Explain how I can configure Firebase Authentication in the Firebase Console.
- Explain how to test registration and login.)

3. Firebase

(Prompt: 4

Now I want you to integrate Firebase Firestore into my existing authentication system and finalize my login page.



First, inspect all existing authentication-related files and understand how Firebase Authentication is currently implemented.



Requirements:

### 1. Firestore user records

After a user successfully creates an account:

- Create a document in a Firestore collection called "users".
- Use the authenticated user's Firebase UID as the document ID.
- Store the following information:
  - uid
  - email
  - createdAt (account creation date)

After a user successfully logs in:

- Update their existing Firestore document with:
  - lastLogin (most recent login date)
  - email

Use Firebase server timestamps where appropriate.

### 2. Authentication persistence

- Make sure Firebase remembers the user's authentication session according to the browser's authentication persistence settings.
- Ensure users remain authenticated when navigating between pages.

### 3. Error handling

- Handle Firestore errors appropriately.
- Prevent duplicate user documents.
- Make sure login still provides clear feedback if saving login information fails.
- Never store user passwords in Firestore.

### 4. Final testing

Check the following:

- New users can create accounts.
- Existing users can log in.
- Incorrect passwords produce appropriate errors.
- Empty fields are rejected.
- Password reset works.
- Firestore creates user records.
- Login dates update correctly.
- Users are redirected to index.html after successful authentication.

### 5. Final code organization

- Keep HTML, CSS, and JavaScript organized.
- Remove unnecessary duplicate code.
- Do not modify unrelated website features.
- Preserve my existing login page design.

Finally, explain:

1. Which files were modified.
2. How the authentication system works.
3. How Firestore stores user information.
4. How I can test everything.
5. Any remaining Firebase configuration or security rules I need to complete.

Do not claim something works unless you have actually verified it.)

4. Firestore

(Prompt: 5
I want you to create the main page for my web project.



**Main file:** index.html



First, inspect my existing project files, folder structure, CSS styles, fonts, and existing design. Reuse my existing styling wherever possible.

### 1. Navigation bar

Create a navigation bar at the top of the page containing:

- My website logo on the left.
- A profile section on the right.
- A circular profile picture.
- The user's username beside their profile picture.
- A dropdown menu when clicking the profile section.

The dropdown menu should contain:

- My Profile
- Settings (placeholder for future functionality)
- Log Out

### 2. Main content

Create a main content area containing:

- An image upload section.
- A text area where users can write a caption.
- An Upload Post button.
- A main feed section underneath where posts will eventually appear.

### 3. Post layout

Each post should have:

- The author's profile picture.
- The author's username.
- The uploaded image.
- The post caption.
- The date the post was created.

Create a clean and reusable layout for individual posts.

### 4. Design requirements

- Make the website modern and minimalistic.
- Use consistent spacing and typography.
- Make the navigation bar responsive.
- Use CSS Grid or Flexbox where appropriate.
- Make the post feed visually organized.
- Ensure the website works on desktop, tablet, and mobile.

### 5. Code organization

- Keep HTML and CSS separate.
- Create index.css if necessary.
- Do not implement Firebase yet.
- Do not unnecessarily overwrite existing files.
- Use placeholder information for the username and profile picture.

Explain the files you created and how the layout works.)

5. Main Page

(Prompt: 6

Now I want you to integrate the user profile section of my index.html page with Firebase Authentication and Firestore.



First, inspect my existing login system and Firebase configuration. Reuse the existing Firebase initialization instead of creating a second Firebase app.

### 1. Authentication

- Check whether a user is currently authenticated using Firebase Authentication.
- If the user is not authenticated, redirect them to login.html.
- If the user is authenticated, retrieve their user information.
- Use Firebase's authentication state listener to handle login sessions properly.

### 2. User profile information

Retrieve the user's profile information from the Firestore collection called "users".



The user document should contain:

- uid
- email
- username
- profilePicture

Display the following information in the top-right navigation bar:

- The user's username.
- Their profile picture.

If the username or profile picture does not exist yet, display a sensible default.

### 3. Profile dropdown

Make the profile section clickable.



When clicked, display a dropdown containing:

- My Profile
- Settings
- Log Out

For now, My Profile and Settings can be placeholders.

### 4. Logout functionality

When the user clicks Log Out:

- Sign them out using Firebase Authentication.
- Redirect them to login.html.
- Make sure their authenticated session is properly ended.

### 5. Important

- Do not modify my existing login functionality unnecessarily.
- Do not duplicate Firebase initialization.
- Reuse my existing CSS design.
- Keep the JavaScript organized in a separate file if appropriate.
- Explain how the profile information is retrieved and displayed.

If my registration system does not currently collect a username, explain how we can add username creation without breaking existing accounts.)

6. Login and Log out

(Prompt: 7

Now I want you to implement image uploading functionality for my main page.



First, inspect my existing index.html, CSS, JavaScript, and Firebase configuration. Preserve the existing design and functionality.

### 1. Image selection

Allow users to select an image from their computer or mobile device.



Requirements:

- Support JPG, JPEG, PNG, and WEBP images.
- Allow only image files.
- Set a reasonable maximum upload size of 5 MB.
- Display an error message if the selected file is invalid.

### 2. Image preview

After selecting an image:

- Display a preview before uploading.
- Allow users to remove the selected image.
- Make sure the preview fits inside the upload container without stretching the image.

### 3. Caption

Allow users to write a caption for their image.



Requirements:

- Use a textarea.
- Allow multiple lines.
- Set a reasonable character limit.
- Display the remaining character count.

### 4. Firebase Storage

When the user clicks Upload Post:

- Upload the selected image to Firebase Storage.
- Organize uploaded images into folders based on the user's Firebase UID.
- Generate a download URL after the upload finishes.
- Handle upload errors appropriately.

### 5. Upload feedback

- Display an uploading indicator.
- Disable the upload button while uploading.
- Display a success message after the image uploads.
- Prevent users from accidentally submitting the same post multiple times.

### 6. Important

- Do not store image files directly inside Firestore.
- Firebase Storage should hold the actual image files.
- Firestore integration for saving post information will be implemented in the next step.
- Do not modify unrelated files.
- Explain how Firebase Storage works and what configuration I need to enable it in Firebase Console.)

7. Add image uploading using Firebase Storage

(Prompt: 8
Now I want you to review and finalize my main page and its Firebase integration.



Inspect all relevant HTML, CSS, JavaScript, Firebase Authentication, Firestore, and Firebase Storage code.

### 1. Firebase security

Review my Firestore Security Rules and Firebase Storage Security Rules.



Requirements:

- Only authenticated users can create posts.
- Users can only upload images under their own Firebase UID folder.
- Users cannot create posts claiming to be another user.
- Users cannot modify another user's profile information.
- Users cannot modify or delete another user's posts.
- Validate image file types and sizes.
- Ensure users cannot upload unauthorized files.

Create or suggest appropriate Firebase Security Rules.

### 2. Authentication

Verify:

- Unauthenticated users cannot access index.html functionality.
- Authenticated users can access the main page.
- The user's username and profile picture load correctly.
- Logout works correctly.

### 3. Post functionality

Verify:

- Images upload successfully.
- Captions are saved correctly.
- Post information is saved in Firestore.
- Posts appear in the feed.
- New posts appear automatically.
- Newest posts appear first.
- Invalid images are rejected.

### 4. Performance

- Avoid unnecessary Firestore requests.
- Properly unsubscribe from real-time listeners when they are no longer needed.
- Avoid duplicate event listeners.
- Use image loading optimization where appropriate.
- Handle missing or unavailable images gracefully.

### 5. Code organization

- Keep HTML, CSS, and JavaScript separated.
- Remove unnecessary duplicate code.
- Keep functions organized and readable.
- Do not rewrite working functionality unnecessarily.

### 6. Final explanation

Explain:

- Which files were created or modified.
- How image uploading works.
- How Firestore saves and retrieves posts.
- How Firebase Storage stores images.
- Which Firebase Security Rules I need to publish.
- Any remaining issues that need my attention.

Do not claim something works unless you have actually tested it.)