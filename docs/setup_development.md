Install Node

Check the Shell
echo $SHELL

Create zshrc if not exists otherwise nvm installation fails
touch ~/.zshrc

Install NVM
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash

Install node
nvm install 18 
nvm list

Use installed node version
nvm use v18.XX.X
