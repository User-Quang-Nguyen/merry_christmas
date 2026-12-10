(function () {
  'use strict';

  window.GIFT_ITEMS = [
    {
      id: 'teddy-bear',
      name: 'Gấu Bông Noel',
      image: 'assets/gifts/teddy-bear.png',
      description: 'Một cái ôm ấm áp xua tan cái lạnh mùa đông, luôn ở bên bạn mỗi ngày.'
    },
    {
      id: 'candy-cane',
      name: 'Kẹo Gậy Ngọt Ngào',
      image: 'assets/gifts/candy-cane.png',
      description: 'Vị ngọt bạc hà dịu nhẹ, mang theo những điều bất ngờ dễ thương.'
    },
    {
      id: 'stocking',
      name: 'Tất Đựng Quà May Mắn',
      image: 'assets/gifts/stocking.png',
      description: 'Đầy ắp kẹo ngon và niềm vui nhỏ xinh cho một mùa lễ hội rộn ràng.'
    },
    {
      id: 'gingerbread',
      name: 'Bánh Quy Gừng Vui Vẻ',
      image: 'assets/gifts/gingerbread.png',
      description: 'Thơm lừng hương quế ấm áp, gửi gắm nụ cười giòn tan đến bạn.'
    },
    {
      id: 'snow-globe',
      name: 'Quả Cầu Tuyết Kỳ Diệu',
      image: 'assets/gifts/snow-globe.png',
      description: 'Lắc nhẹ một cái là cả bầu trời tuyết lung linh và điều ước thành hiện thực.'
    },
    {
      id: 'hot-cocoa',
      name: 'Cacao Nóng Marshmallow',
      image: 'assets/gifts/hot-cocoa.png',
      description: 'Ngọt béo dịu dàng, giữ ấm đôi tay và sưởi ấm trái tim đêm Giáng Sinh.'
    }
  ];

  window.CHRISTMAS_WISHES = [
    // Ấm áp, chân thành cho gia đình & bạn bè
    'Chúc bạn và gia đình một mùa Giáng Sinh an lành, ấm áp, tràn ngập tiếng cười và yêu thương.',
    'Mong ánh đèn Noel sẽ sưởi ấm từng góc nhỏ trong ngôi nhà bạn, mang đến bình yên và hạnh phúc trọn vẹn.',
    'Giáng Sinh đến rồi, chúc những người bạn thương yêu luôn khỏe mạnh, bình an và mãi ở bên nhau.',
    'Chúc bạn có một đêm Noel thật dịu dàng: ngoài trời có thể lạnh, nhưng trong tim luôn đầy ắp nắng ấm.',
    'Cảm ơn bạn đã là một phần tuyệt vời của năm nay. Chúc bạn Giáng Sinh an nhiên và năm mới thật rực rỡ!',
    'Mong mọi muộn phiền của năm cũ sẽ tan theo làn tuyết, nhường chỗ cho những điều tốt đẹp đang chờ bạn phía trước.',
    'Chúc gia đình mình luôn sum vầy, đủ đầy sức khỏe và giữ mãi ngọn lửa ấm áp như đêm Giáng Sinh này.',
    'Gửi đến bạn một cái ôm thật chặt từ phương xa, chúc mùa lễ hội của bạn ngập tràn phép màu và niềm vui.',
    'Chúc bạn luôn giữ được sự bình yên trong tâm hồn, nụ cười trên môi và thật nhiều may mắn trong năm tới.',
    'Hy vọng mọi điều ước bạn gửi gắm dưới cây thông đêm nay đều sẽ nhẹ nhàng trở thành sự thật.',

    // Dễ thương, hóm hỉnh, nhẹ nhàng
    'Noel này chúc bạn ăn bánh không lo tăng cân, uống cacao nóng không bị bỏng lưỡi và ví tiền lúc nào cũng rủng rỉnh!',
    'Ông già Noel bảo năm nay bạn ngoan lắm, nên phần thưởng là 365 ngày sắp tới toàn chuyện vui thôi nhé!',
    'Chúc bạn Giáng Sinh không lạnh, nếu chưa có gấu thì đã có gấu bông Noel và thật nhiều đồ ăn ngon bên cạnh rồi!',
    'Thông báo: Bạn vừa nhận được một gói combo "Vui vẻ - Xinh đẹp - May mắn" không giới hạn từ đội ngũ tuần lộc!',
    'Chúc bạn đêm Noel ngủ thật ngon, sáng mai thức dậy thấy mọi deadline tự động biến mất và niềm vui tự tìm đến.',
    'Cầu cho cây thông nhà bạn luôn sáng đèn, và nụ cười của bạn lúc nào cũng tỏa sáng hơn cả ngôi sao trên đỉnh cây!',
    'Giáng Sinh vui vẻ nhé! Mong mọi điều dễ thương nhất thế gian sẽ xếp hàng gõ cửa nhà bạn tối nay.',
    'Chúc bạn mùa Noel này vừa có quà xịn, vừa có người thương, còn nếu thiếu món nào thì tự thưởng cho mình gấp đôi nhé!',
    'Đừng quên mỉm cười thật tươi tối nay, vì biết đâu phép màu Giáng Sinh đang chụp lén bạn đấy!',
    'Chúc bạn một mùa lễ hội ngọt như kẹo gậy, thơm như bánh quy gừng và ấm áp như ly cacao đầy marshmallow!'
  ];

  window.CARD_THEMES = [
    {
      id: 'wax-crimson',
      name: 'Thư Cổ Sáp Đỏ',
      shortName: 'Sáp Đỏ',
      postmarkLeft: '24 · XII · ĐÊM GIÁNG SINH',
      postmarkRight: 'BƯU THIẾP RỪNG THÔNG',
      kicker: 'MÓN QUÀ TRONG GÓI NHỎ',
      salutation: 'Gửi bạn thương mến,',
      signoff: 'Thương chúc bạn một mùa Noel bình yên & diệu kỳ,',
      signature: 'Từ khu rừng tuyết đêm',
      bg: '#F5EFE3',
      bgGradient: '#EFE6D2',
      ink: '#2E1E17',
      accent: '#B5373D',
      gold: '#E7BD73',
      border: 'rgba(181, 55, 61, 0.34)',
      sealType: 'wax'
    },
    {
      id: 'midnight-star',
      name: 'Bưu Thiếp Đêm Sao',
      shortName: 'Đêm Sao',
      postmarkLeft: '24 · XII · ÁNH TRĂNG BẠC',
      postmarkRight: 'THƯ TRỜI ĐÊM NOEL',
      kicker: 'ÁNH SAO GỬI TRAO',
      salutation: 'Dưới bầu trời đầy sao,',
      signoff: 'Mong ánh trăng đêm nay mang bình an đến bên bạn,',
      signature: 'Ký tên: Đêm Giáng Sinh',
      bg: '#0C1E33',
      bgGradient: '#071322',
      ink: '#F5EFE3',
      accent: '#E7BD73',
      gold: '#E7BD73',
      border: 'rgba(231, 189, 115, 0.44)',
      sealType: 'star'
    },
    {
      id: 'pine-kraft',
      name: 'Thiệp Kraft Nhánh Thông',
      shortName: 'Giấy Kraft',
      postmarkLeft: '24 · XII · RỪNG THÔNG TUYẾT',
      postmarkRight: 'BƯU KIỆN THỦ CÔNG',
      kicker: 'HƯƠNG THÔNG ẤM ÁP',
      salutation: 'Gửi người giữ lửa mùa đông,',
      signoff: 'Chúc từng ngày mới đều thơm dịu như cành thông non,',
      signature: 'Xưởng gỗ nhỏ bên đồi',
      bg: '#DFC9A6',
      bgGradient: '#CEB288',
      ink: '#2C2016',
      accent: '#123D32',
      gold: '#B5373D',
      border: 'rgba(18, 61, 50, 0.38)',
      sealType: 'pine'
    },
    {
      id: 'royal-velvet',
      name: 'Thiệp Nhung Đỏ Hoàng Gia',
      shortName: 'Nhung Đỏ',
      postmarkLeft: '24 · XII · LỄ HỘI AN LÀNH',
      postmarkRight: 'THIỆP CHÚC ĐẶC BIỆT',
      kicker: 'ĐIỀU ƯỚC ĐỎ THẮM',
      salutation: 'Thân gửi bạn thật nhiều yêu thương,',
      signoff: 'Chúc trái tim bạn luôn rộn ràng niềm vui đêm Giáng Sinh,',
      signature: 'Gửi từ trái tim ấm áp',
      bg: '#7A1E24',
      bgGradient: '#5B1419',
      ink: '#F8F1E4',
      accent: '#E7BD73',
      gold: '#E7BD73',
      border: 'rgba(231, 189, 115, 0.5)',
      sealType: 'gold'
    }
  ];

  window.GROUND_CARDS = [
    {
      id: 'g1',
      kind: 'openable',
      theme: 'midnight-star',
      title: 'Bưu Thiếp Dưới Ánh Trăng',
      image: 'assets/gifts/snow-globe.png',
      description: 'Tấm bưu thiếp rơi nhẹ trên triền tuyết, góc giấy còn vương bụi sao vàng óng.',
      wish: 'Có những phép màu không nằm trong hộp quà lớn, mà lặng lẽ rơi xuống ngay dưới chân bạn. Nghe nói ánh đèn ấm bên căn nhà gỗ kia đang chờ người viết điều ước riêng đấy!',
      ariaLabel: 'Nhặt bưu thiếp đêm sao rơi trên tuyết'
    },
    {
      id: 'g2',
      kind: 'surprise',
      theme: 'wax-crimson',
      teaseText: 'Ôi! Tờ này là hóa đơn... 12 củ cà rốt của đội tuần lộc!',
      ariaLabel: 'Chạm vào phong bì đỏ nhỏ trên tuyết'
    },
    {
      id: 'g3',
      kind: 'openable',
      theme: 'pine-kraft',
      title: 'Lá Thư Giấy Kraft Hương Quế',
      image: 'assets/gifts/gingerbread.png',
      description: 'Một phong thư giấy nâu buộc sợi gai mộc mạc, thoang thoảng mùi bánh gừng mới nướng.',
      wish: 'Chúc bạn một đêm Giáng Sinh thật thảnh thơi: đặt mọi âu lo xuống bãi tuyết này, chỉ giữ lại nụ cười và những người thương yêu bên cạnh.',
      ariaLabel: 'Mở lá thư giấy kraft trên tuyết'
    },
    {
      id: 'g4',
      kind: 'surprise',
      theme: 'midnight-star',
      teaseText: 'Gió đông vừa thổi bay mất chữ rồi! Thử chạm chiếc khác xem sao nhé!',
      ariaLabel: 'Chạm vào tấm thiệp nhỏ phủ tuyết'
    },
    {
      id: 'g5',
      kind: 'openable',
      theme: 'royal-velvet',
      title: 'Thiệp Nhung Bí Mật Bên Nhà Gỗ',
      image: 'assets/gifts/hot-cocoa.png',
      description: 'Tấm thiệp nhung đỏ cài một nhành tầm gửi, dường như vừa được gửi từ căn nhà gỗ ấm áp.',
      wish: 'Nếu bạn muốn tự tay viết lời chúc và gắn ảnh Chibi của mình lên cây thông, hãy gõ nhẹ vào căn nhà gỗ đang sáng đèn bên kia đồi tuyết nhé!',
      ariaLabel: 'Mở tấm thiệp nhung đỏ gần ngôi nhà gỗ'
    }
  ];

  window.CHIBI_COSTUMES = [
    { id: 'santa', name: 'Ông Già Noel' },
    { id: 'elf', name: 'Yêu Tinh Tuyết' },
    { id: 'reindeer', name: 'Tuần Lộc Đỏ' },
    { id: 'classic', name: 'Vòng Nguyệt Quế' }
  ];
})();
