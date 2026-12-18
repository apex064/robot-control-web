# ROVER Control — web client

A mobile-first Next.js control dashboard for the `robot_v2` Raspberry Pi controller. It uses the existing Pi WebSocket protocol and does not replace the hardware controller, safety governor, sensors, camera pipeline, or AI brain.

## Features

- Responsive phone-first dashboard; can be added to an iPhone/Android home screen as a PWA.
- Authenticated outbound relay from the Pi, with reconnect handling.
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

Open `http://localhost:3000` on the computer or deploy the frontend to Vercel.

The dashboard uses an Upstash Redis relay because Vercel Functions do not provide a persistent WebSocket server.

1. Create a Redis database in the Upstash console. In its database details, open the REST API section and copy the REST URL and REST token.
2. Generate a long random relay secret on a trusted computer with `openssl rand -hex 32`. Do not commit it or send it in chat.
3. In the Vercel project for this app, open **Settings → Environment Variables** and add these for **Production**:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `ROBOT_RELAY_TOKEN` (the generated relay secret)

4. Redeploy the Vercel project so the new environment values are active.
5. On the Pi, store the same relay secret in `/etc/robot-v2.env` as `ROBOT_RELAY_TOKEN=<secret>`. The included systemd service reads this file. The relay URL defaults to `https://robot-control-web.vercel.app`; override it with `ROBOT_RELAY_URL` if deploying elsewhere.
6. Enter the relay secret in the dashboard Settings and press Connect.

The Pi initiates outbound HTTPS requests; it does not need a public IP, port forwarding, or an exposed `/ws` port.

## Start On Pi Boot

The included `pi/robot-v2.service` starts the robot headless in `idle` mode with the line sensor disabled. Disabling the line sensor also disables the table-edge guard; keep the robot away from table edges.

After copying the `pi/` folder to `/home/apex064/pi`, configure the secret file and enable the service on the Pi:

```bash
sudoedit /etc/robot-v2.env
sudo chmod 600 /etc/robot-v2.env
sudo install -m 644 /home/apex064/pi/robot-v2.service /etc/systemd/system/robot-v2.service
sudo systemctl daemon-reload
sudo systemctl enable robot-v2.service
sudo reboot
```

Put `ROBOT_RELAY_TOKEN=<same-secret>` in the environment file. Check startup with `sudo systemctl status robot-v2.service` and view logs with `sudo journalctl -u robot-v2.service -f`. Disable automatic startup with `sudo systemctl disable --now robot-v2.service`.

The Pi's local protocol remains available for trusted-LAN clients:

- WebSocket `GET /ws`
- client JSON: `cmd`, `stop`, `mode`, `text`, `calibrate`, `scan`
- server JSON: `sensors`, `say`
- server binary camera frame: byte `0x02` followed by JPEG bytes

## Deploy to Vercel

Import this folder into Vercel. Framework: Next.js; build command `next build`; output settings should remain the Next.js defaults. Add the three relay environment variables above and connect an Upstash Redis database before deploying.

After deployment, open the Vercel URL on the phone and enter the relay token in Settings.

### Network/security note

The browser and Pi communicate through authenticated HTTPS API requests and Upstash Redis; no inbound connection to the Pi is used. Camera streaming is not currently relayed through the cloud.

If the Pi is on a different Wi-Fi network from the phone, its `192.168.x.x` address will not be reachable. Use a private overlay network/tunnel such as Tailscale. Do not publicly expose port 9100 without authentication and transport security.

## Important safety notes

- Motor safety remains on the Raspberry Pi. The dashboard is only a command client.
- The dashboard sends a stop command when the joystick is released, the page is hidden, or the browser client disconnects cleanly. A sudden phone/network/power failure cannot guarantee that a browser event is delivered; configure a command watchdog/dead-man timeout on the Pi for real-world operation.
- The supplied Pi WebSocket server still has no authentication. Keep port `9100` on a trusted LAN and do not expose it publicly; the cloud relay uses the shared token.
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
