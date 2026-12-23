@echo off
cd /d %~dp0
start "" http://127.0.0.1:8962/2d.html
python -m http.server 8962 --bind 127.0.0.1
