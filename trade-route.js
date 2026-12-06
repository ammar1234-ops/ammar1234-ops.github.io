(function(){
 function route(){var width=Math.min(innerWidth,document.documentElement.clientWidth||innerWidth,window.visualViewport?visualViewport.width:innerWidth),target=width<1120?'trade-mobile.html':'terminal.html';if(!location.pathname.endsWith('/'+target))location.replace(target+location.search+location.hash);}
 route();addEventListener('resize',route);
})();
