@echo off
cd /d "%~dp0"
start "" http://127.0.0.1:8940
node serve.mjs 8940
