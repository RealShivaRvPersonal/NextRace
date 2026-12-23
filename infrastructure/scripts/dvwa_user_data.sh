#!/bin/bash

echo "Installing DVWA on the victim machine"

dvwa_install_script=https://raw.githubusercontent.com/IamCarron/DVWA-Script/main/Install-DVWA.sh

apt-get update -y

apt-get upgrade -y

bash -c "$(curl --fail --show-error --silent --location $dvwa_install_script)"

