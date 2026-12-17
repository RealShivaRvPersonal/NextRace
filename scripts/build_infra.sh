#!/bin/bash

echo "Build venv for aws infra setup"
source infrastructure/.venv/bin/activate # On Windows, run `.\venv\Scripts\activate` instead

echo "Install python packages required for aws infra setup"
python3 -m pip install -r infrastructure/requirements.txt


echo "AWS REGION:- $CDK_DEFAULT_REGION"

sudo apt update -y

sudo apt install nodejs -y

echo "Installed NodeJS version:- $(node -v)"

sudo apt install npm -y

echo "Installed NPM version:- $(npm --version)"

sudo apt install curl -y

curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install
rm -rf awscliv2.zip aws/

sudo npm install -g aws-cdk

cdk --version

cd infrastructure && cdk synth --quiet > /dev/null 2>&1 && \
cdk deploy --require-approval never --quiet > /dev/null 2>&1