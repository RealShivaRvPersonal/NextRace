#!/bin/bash

echo "Installing DVWA on the victim machine"

dvwa_install_script=https://raw.githubusercontent.com/IamCarron/DVWA-Script/main/Install-DVWA.sh

dvwa_source_path=/var/www/html/DVWA/*

dvwa_target_path=/var/www/html/

apt-get update -y

apt-get upgrade -y

bash -c "$(curl --fail --show-error --silent --location $dvwa_install_script)"

mv $dvwa_source_path $dvwa_target_path

cd $dvwa_target_path && mv index.html index_old.html