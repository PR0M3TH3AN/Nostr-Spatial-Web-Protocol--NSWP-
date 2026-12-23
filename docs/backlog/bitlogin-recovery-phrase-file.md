# BitLogin: save the recovery phrase as a text file

- **Asked:** 2026-12-23, by the owner: "I want to make signing up for bitlogin easier. So rather than only allowing users to write
  down their seed and type in the test 3 words, I'd like to have the option to download the recovery seed as a TXT file. This way they
  could open and read it as well. Include info about how important the recovery seed is and that it's the only way to recover your
  account should the username and password be forgotten, or lost by all relays."
- **Who:** BitLogin.
- **State:** asked; with BitLogin since the same day.

## How it is today

Sign-up shows 12 words, then hides them and asks for three of them. There is no file for the words. An imported account can already
save its private key as a text file.

## The way recommended

- The screen keeps showing the words and offers two ways on: download the text file, or write the words down and type three, as today.
- After the download one press goes on: "I can read them, continue". A page can't know whether a file was really saved.
- The file holds the words in order, the account's name and public key, the date, what the words are for, how to get the account back,
  and how to keep the file safe.
- It says truly what the words don't bring back, and says the right thing for passkey accounts and for imported keys.
- The file is made in the page and sent nowhere.

## Done looks like

Somebody new signs up on a phone and on a computer, saves the file, opens it and reads the words, and is in without typing any of them.
With that file alone they get the account back on another device.
