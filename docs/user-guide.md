# CarePoint User Guide

This guide explains the main workflows for the four account roles. The screen names may vary slightly as the interface is updated.

## Sign in

1. Open the CarePoint website.
2. Select Sign In.
3. Enter the email address and password assigned to your account.
4. The application opens the workspace allowed for your role.

There are no shared default passwords. The clinic administrator creates staff accounts. A patient can register through the public website.

## Administrator

The administrator manages clinic setup and user access.

1. Open Departments and add or update the clinic departments.
2. Open Doctors and register each doctor.
3. Assign every doctor to one or more departments and choose a primary department.
4. Set the doctor's weekly availability and appointment slot length.
5. Open Users and create the required doctor and receptionist login accounts. Enter a staff name for administrator/receptionist accounts and link each doctor account to the correct doctor record.
6. Review Patients and Appointments when needed.
7. Open Reports to review the clinic summary and export filtered appointment data.
8. Use the notification bell to review appointment changes.

Keep at least one active administrator account. The system blocks deactivation of the last active administrator.

## Receptionist

The receptionist manages the front desk.

1. Open Patients to search for an existing patient or register a new patient.
2. Open Appointments or Book Visit.
3. Select the patient, doctor, date and available time.
4. Save the booking and check the appointment status.
5. Confirm, cancel or reschedule appointments when requested.
6. Use Reports for daily operations and the CSV export when authorized.
7. Review notifications for appointment changes.

## Doctor

The doctor sees their own schedule and assigned patient visits.

1. Sign in using the doctor account linked to the doctor's staff record.
2. Open Appointments to review the personal schedule.
3. Open a visit to review the patient information needed for that visit.
4. Record the appropriate visit outcome by marking the appointment completed or no-show.
5. Use Reports to review the doctor's own appointment statistics.
6. Review notifications for bookings, rescheduling and status changes.

The doctor patient directory intentionally hides patient phone numbers, email addresses and dates of birth.

## Patient

The patient can manage their own account and appointments.

1. Register or sign in.
2. Open Doctors to browse the available clinic doctors.
3. Open Book Visit and select a doctor, date and available slot.
4. Provide the reason for the visit if needed and submit the booking.
5. Open My Visits to view upcoming and previous appointments.
6. Cancel an eligible scheduled appointment when necessary.
7. Open Profile to update personal details or change the password.
8. Upload a JPG, PNG, or WebP profile photo (maximum 5 MB), preview it in the account, or remove it to return to initials. The photo is stored with the account and is returned only through authenticated API access.
9. Use the notification bell to see appointment updates.

Patients can only view and manage their own appointments and notifications.

## Profile photos

Patients, doctors, receptionists and administrators can upload or replace a profile photo from their Profile page. JPG, PNG and WebP are accepted up to 5 MB. The application checks the declared type against the file signature, stores the image in the user record, and requires authentication to retrieve or remove it. If no photo is present, the interface displays the account initials.

## Notifications

The notification center displays appointment booking, rescheduling and status updates. The unread counter refreshes automatically while the user is signed in and the browser tab is active. Users can mark one notification or all notifications as read.

## Important data and safety rules

- Use synthetic records for university demonstrations.
- Do not enter real patient medical information into this educational project.
- Do not share passwords or administrator access.
- A user account must be active to sign in.
- Appointment times use the Asia/Dushanbe clinic timezone.
- The application is not certified for real clinical use. Real deployment requires a security, privacy, clinical and regulatory assessment.

## Messages and consultations

### Patient

1. Sign in and open **Messages** in the patient portal.
2. Choose an appointment from **Start from an appointment** to open the persistent conversation with its assigned doctor.
3. Send a secure text message. The same conversation remains available for later visits with that doctor.
4. Voice and video buttons become usable only for a confirmed appointment during the call window (15 minutes before through 15 minutes after the scheduled appointment end). If calls are unavailable, send a message instead.
5. During a call, allow microphone/camera access in the browser. You can mute, toggle the camera, and end the call. CarePoint stores call status and duration, not audio/video recordings.

### Doctor

1. Sign in with a doctor account linked to your doctor record.
2. Open **Messages & Calls** in the doctor workspace.
3. Set call availability to Available, Busy, or Unavailable. This is separate from whether you are logged in.
4. Open a patient conversation to review messages and reply. Incoming calls appear while the communication page is open; accept or decline them.

### Clinic administrator setup

Doctor roster records need a linked doctor login before the doctor can receive messages or calls. Use **User Accounts** to create a user with role **doctor**, select the matching doctor record, and set a temporary password securely. Do not share passwords in messages or source code.

### Calling requirements

Voice/video require a modern browser, HTTPS (or localhost during development), and microphone/camera permission. Configure a TURN relay using TURN_URLS, TURN_USERNAME, and TURN_CREDENTIAL for reliable connections across restrictive networks. Without TURN, some networks may not establish a call. Messaging does not require camera or microphone access.

CarePoint messaging and calls are not an emergency service. Contact local emergency services for urgent medical help.
