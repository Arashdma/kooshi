# Packs what linux/build.sh has already built.
%global debug_package %{nil}
%global __os_install_post %{nil}
%global _build_id_links none
Name: kooshi
Version: %{version}
Release: 1
Summary: Reads Persian bank statements and shows where the money went
License: MIT
URL: https://kooshi.pages.dev
# By the name of the file, because every distribution calls the package something else.
AutoReq: no
Requires: libwebkit2gtk-4.1.so.0()(64bit), libgtk-3.so.0()(64bit), xdg-utils

%description
Works offline: the system refuses it every internet connection.

%install
cp -a %{tree}/. %{buildroot}/

%files
/usr/bin/kooshi
/usr/lib/kooshi
/usr/share/applications/*
/usr/share/mime/packages/*
/usr/share/icons/hicolor/*/*/*
/usr/share/doc/kooshi
