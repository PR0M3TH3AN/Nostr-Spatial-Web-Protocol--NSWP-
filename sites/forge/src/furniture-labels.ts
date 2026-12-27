// Labels belong to these exact Studio versions. A maker's alterations must
// never acquire our permission statement just by keeping the name.
export const furnitureUse = "Anyone may use and change it, in any world.";
const titles = new Map([
  // Preserve the labels for the first local room snapshots too.
  ["6bb0b3fe0b62a87ae39be5dac739f07b176c5bbcd0972c705641167d44be1933", "Wood stove"],
  ["31d34a667e14a391702a2bdcbc4479da00d79c5d2e7f6da8a411c7b1e0674490", "Oil lamp"],
  ["f509fe10b86e47ca3c24ed7320a54a965461e7dfa84a7a74533f9c46dc2bdc90", "Oak table"],
  ["63ef2ba31aefeec465a87f51827925550f3d363a403ac79493387e0fd5524703", "Spindle chair"],
  ["19f2f5bf5883bc5563b5df0ce70d41c3cd4c661c88e9d1492a82745a54f63cb6", "Wood stove"],
  ["a335be3488c09cf96da587441b51f0b9d15187f3be86a8cc24d49630af200026", "Oil lamp"],
  ["5f32aa301f922b81c9441dd5c2a3b2766df1023c97b6acf3ab7049c54f8a6297", "Steel desk"],
  ["b9986ce94fa6fa90e816f84657042415c153008be8efd91a15c15c635d699de4", "Locker 11"],
  ["125d4cd959a154f68fd2803dc598f942afb0c2afd13fc4e402fc7379fbf68dc1", "Oak bed"],
  ["2a5917b10d69ed7e3bc78866ead720a90951a51bfc1978b6685fabcf86b98607", "Bookshelf"],
  ["0015b5d387a1ddb373b766428e9c537c275aa604ffbc5d2443871ecf5c6fc03e", "Travelling trunk"],
  ["4b34021f2f8c2a2b05d665b1b2040e6d76a67bf1444e26a4f885627dce629e07", "Steel bunk"],
  ["c96e3f726ac65d63c4be0dede0776d31d68888ab66b4f51dc20c8495346a33e9", "Field radio"],
  ["d0fa0feba77fa5aa0fa95a4069b34bd43bf13780b97f3a39411e5ad7502795fe", "Supply crate"],
]);
export const furnitureTitle = (hash: string) => titles.get(hash);
