// Labels belong to these exact Studio versions. A maker's alterations must
// never acquire our permission statement just by keeping the name.
export const furnitureUse = "Anyone may use and change it, in any world.";
const titles = new Map([
  ["f509fe10b86e47ca3c24ed7320a54a965461e7dfa84a7a74533f9c46dc2bdc90", "Oak table"],
  ["63ef2ba31aefeec465a87f51827925550f3d363a403ac79493387e0fd5524703", "Spindle chair"],
  ["6bb0b3fe0b62a87ae39be5dac739f07b176c5bbcd0972c705641167d44be1933", "Wood stove"],
  ["31d34a667e14a391702a2bdcbc4479da00d79c5d2e7f6da8a411c7b1e0674490", "Oil lamp"],
  ["5f32aa301f922b81c9441dd5c2a3b2766df1023c97b6acf3ab7049c54f8a6297", "Steel desk"],
  ["b9986ce94fa6fa90e816f84657042415c153008be8efd91a15c15c635d699de4", "Locker 11"],
]);
export const furnitureTitle = (hash: string) => titles.get(hash);
