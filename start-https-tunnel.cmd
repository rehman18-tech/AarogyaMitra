@echo off
echo Starting free HTTPS tunnel via localhost.run to http://127.0.0.1:8140 ...
echo Keep this window open during the demo. Close this window to stop external access.
ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:127.0.0.1:8140 nokey@localhost.run
