# ROVER Control — web client

A mobile-first Next.js control dashboard for the `robot_v2` Raspberry Pi controller. It uses the existing Pi WebSocket protocol and does not replace the hardware controller, safety governor, sensors, camera pipeline, or AI brain.

## Features

- Responsive phone-first dashboard; can be added to an iPhone/Android home screen as a PWA.
- Direct WebSocket connection to the Pi at `/ws`, with reconnect handling.
- Live sensor telemetry, line sensor values, IMU, safety flags, LiDAR scan/radar.
- JPEG camera frames using the existing binary `0x02 + JPEG` packet format.
- Touch joystick for mecanum forward/back and strafe movement.
- Rotation controls, drive power, emergency stop.
- Existing modes: `idle`, `wander`, `follow`, `line`, `animal`, `neural`.
- Calibrate, request scan, and send natural-language text commands.

## Run locally

Requirements: Node.js 20.9+ (Node 22 LTS recommended) and npm.

```bash
cd robot-control-web
npm install
npm run dev
```

Open `http://localhost:3000` on the computer. For a phone on the same Wi-Fi, open `http://<computer-LAN-IP>:3000` or deploy the frontend and enter the Pi's LAN address in Settings.

1. Start the existing robot program on the Pi as usual (`python3 pi/main.py --mode neural` or your preferred mode).
2. Confirm the Pi WebSocket server is listening on port `9100` (the current `pi/ws_server.py` starts it from the robot stack).
3. Connect the phone and Pi to the same Wi-Fi/LAN.
4. In the dashboard, open Settings and set `ws://<PI-LAN-IP>:9100/ws`, e.g. `ws://192.168.1.105:9100/ws`.
5. Press Connect. The dashboard remembers the endpoint in browser local storage.

The Pi's existing protocol is expected:

- WebSocket `GET /ws`
- client JSON: `cmd`, `stop`, `mode`, `text`, `calibrate`, `scan`
- server JSON: `sensors`, `say`
- server binary camera frame: byte `0x02` followed by JPEG bytes

## Deploy to Vercel

Push this folder to a Git repository and import it into Vercel. Framework: Next.js; build command `next build`; output settings should remain the Next.js defaults. No server-side environment variable is required because the browser connects directly to the Pi.

After deployment, open the Vercel URL on the phone and configure the robot endpoint in Settings.

### Network/security note

The browser, not Vercel, makes the robot connection. Vercel does not proxy the WebSocket and your robot is not hosted in the cloud. A deployed HTTPS site may be prevented by some browsers from opening an insecure `ws://` connection (mixed-content policy). For reliable use from a Vercel HTTPS page, expose the Pi through a private HTTPS/WSS route (for example a Tailscale Serve endpoint) and enter `wss://.../ws`. Alternatively, run the frontend over local HTTP on the LAN and use `ws://<PI-LAN-IP>:9100/ws` where your browser permits it. Same-Wi-Fi access alone does not override HTTPS mixed-content restrictions.

If the Pi is on a different Wi-Fi network from the phone, its `192.168.x.x` address will not be reachable. Use a private overlay network/tunnel such as Tailscale. Do not publicly expose port 9100 without authentication and transport security.

## Important safety notes

- Motor safety remains on the Raspberry Pi. The dashboard is only a command client.
- The dashboard sends a stop command when the joystick is released, the page is hidden, or the browser client disconnects cleanly. A sudden phone/network/power failure cannot guarantee that a browser event is delivered; configure a command watchdog/dead-man timeout on the Pi for real-world operation.
- The supplied Pi WebSocket server currently has no authentication. Use it only on a trusted LAN until you add pairing/token authentication and WSS.
- Emergency Stop sends the existing `{"type":"stop"}` message, which maps to `_CTL.estop()` in the supplied server.
- Test with wheels raised and a low speed limit before putting the robot on the floor.

## Build check

```bash
npm run build
```

## Project layout

```text
app/       Next.js page, layout, responsive styling
lib/       WebSocket client and protocol types
public/    PWA manifest
```
