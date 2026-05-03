# Traccar Integration Guide

This guide explains how to set up Traccar for the Child Location Monitoring System (CLMS).

## 1. Create a Traccar Account

1.  Visit [Traccar Demo Server](https://demo.traccar.org/) (or your own hosted instance).
2.  Click on **Register** if you don't have an account.
3.  Enter your email, name, and password.
4.  Once logged in, note down your **Email** and **Password**; you will need them for the CLMS backend configuration.

## 2. Configure Backend Environment Variables

To allow the CLMS backend to communicate with Traccar, you must update your `.env` file in the `backend` directory.

1.  Open `backend/.env`.
2.  Add or update the following variables:

```env
# Traccar Integration
TRACCAR_API_URL=https://demo.traccar.org/api
TRACCAR_EMAIL=your-email@example.com
TRACCAR_PASSWORD=your-traccar-password
```

*   `TRACCAR_API_URL`: The base URL of the Traccar API (usually https://demo.traccar.org/api).
*   `TRACCAR_EMAIL`: The email you used to register on Traccar.
*   `TRACCAR_PASSWORD`: The password for your Traccar account.

## 3. Setup Traccar on Mobile Device

To use a smartphone as a tracking device, follow these steps:

1.  Download the **Traccar Client** app from the App Store (iOS) or Play Store (Android).
2.  Open the app and configure the following:
    *   **Device Identifier**: Note this number down (this will be the `device_token` when adding a child in CLMS).
    *   **Server URL**: `https://demo.traccar.org` (or your server URL).
    *   **Location precision**: Set to "High" for better accuracy.
    *   **Frequency**: Set according to your needs (e.g., 60 seconds).
3.  Turn the **Service Status** switch to **ON**.
4.  Verify that the device appears on the Traccar web interface.

## 4. Registering Devices in CLMS

When adding a child to the CLMS system:
1.  Enter the **Device Identifier** from the Traccar Client app into the `Device Token` field.
2.  The system will now link the Traccar data to this child.

## 5. Webhook Setup (Live Updates)

To receive real-time location updates from Traccar into CLMS:
1.  Go to Traccar Settings -> Server -> Attributes.
2.  Add a new attribute:
    *   Name: `forwardedURL`
    *   Value: `http://[YOUR_IP]:5000/api/location/webhook`
