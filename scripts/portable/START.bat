@echo off
chcp 65001 >nul
title Site
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
pause
