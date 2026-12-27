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
  // Small things and the lamp with a rolled rim.
  ["31e967797b3fd71a4039dd935611ce33f9c0318a4ac5b213a0fc2c32a042d0f1", "Oil lamp"],
  ["e82b13fdd91ce198a1df25519bdda4243afc84e17fa19ac4bf24dd011208c250", "Wool rug"],
  ["626cc6973b41133c9ce2144ae6f721ccca948d16989cdb3fd00d935ce00aee6f", "Wall clock"],
  ["333bf984bc41baedfe5573f9123831bb64b58ee511f4a9fddaf62001b017fd87", "Framed picture"],
  ["8a1d1ee5664c3ead7d3b829b5df81a4b5fe7c1356383213edbd6c39f817a00b5", "Rack of firewood"],
  ["2ec32d35ad4b510eeceabfb0613d133574548f35c4c5765b6880701e39124d74", "Coat on a peg"],
  ["da327faf084923aaccb624875aa03ce76aabde7f5e4ccba1bbfe3a64bb42ebf7", "Enamel mug and plate"],
  // Tavern and village
  ["4711bf0723a70bd20c13ccb92dea839ab5d61c1a72ddd89079ef194cb1a990f4", "Bar counter"],
  ["23f0fbd1e4d28192c94509d965e49fc6b97f80a6457049a897446be26c4f6805", "Bar stool"],
  ["0a0e6dbcd4fd390b4897f16f6e6f7dbe17a17bd607868218b73319496adc9e14", "Oak barrel"],
  ["80c588ad9b64b96ac938ee667b0c03a7c68999cc23c9e01f0087cd54570fade3", "Pewter tankard"],
  ["d4dc550e416a822a95bd725c6456f81d0d78f2f75d679e29f65d84c740795264", "Green bottle"],
  ["f1112baef61931a90840a441331b1fc251c2d0b6b59c8e1522685fc74eedc09c", "Shelf of bottles"],
  ["dec0d43e310645e4a3fa4a0e026164d408811f4b56176ca9350908ff77561580", "Wall lantern"],
  ["a494ae95521e4327c8a02d7bcdb9c1a534d9f05ffaf80a81c4287b55ca3aa00a", "Iron chandelier"],
  ["550baac0f6497d2ea692d36bc5192e6889b5684c7f9b2b5ee61a039cd7e477f9", "Hanging sign"],
  ["d7c610ab1d3415539cef73e565159977610e9291d0ae6a9c16bb81f284261b3e", "Long bench"],
  ["55e732dcc0fab34a17a6214167d8a8f46aa4d171dca357781eea5e93192e77b2", "Trestle table"],
  ["8a80124482467951dbb05f8c242412c991df3b2cd46dc8520252171f7a503f25", "Fence section"],
  ["5c5ba17ff10d41f6727c77883f59d68ce50605c4267fe7b3b36e5fecbf9e2034", "Garden gate"],
  ["89c5598d88fb03ac5089e6faac1c85a1ea3ab8c2b65d746416aa9ae11dc965bb", "Village well"],
  ["fca4737640d2d4bc8a75b2f378651a67b3d8a13ae7740fb65fced5aff1895f4c", "Handcart"],
]);
export const furnitureTitle = (hash: string) => titles.get(hash);
