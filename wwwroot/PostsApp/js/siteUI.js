
const periodicRefreshPeriod = 10;
let categories = [];
let selectedCategory = "";
let searchKeyword = "";
let pageManager;
let itemLayout;

let waiting = null;
let waitingGifTrigger = 2000;
let currentPostOperation = null;
const minKeywordLenth = 1;
let showKeywords = true; 

function addWaitingGif() {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
        $("#itemsPanel").append($("<div id='waitingGif' class='waitingGifcontainer'><img class='waitingGif' src='Loading_icon.gif' /></div>'"));
    }, waitingGifTrigger)
}
function removeWaitingGif() {
    clearTimeout(waiting);
    $("#waitingGif").remove();
}

Init_UI();

async function Init_UI() {
    pageManager = new PageManager('scrollPanel', 'itemsPanel', 'sample', renderPosts);

    $('#createPost').on("click", async function () {
        renderCreatePostForm();
    });

    $('#abort').on("click", async function () {
        showPosts();
        deleteError();
    });

    $('#commitCheck').off('click').on('click', async function(e){
        e.preventDefault();               
        console.log("check clicked");   
        await saveOrDeletePost();       
    });

    $('#aboutCmd').on("click", function () {
        renderAbout();
    });

    $('#dynamicSearchInput').on('input', function() {
        searchKeyword = $(this).val().trim();
        pageManager.reset();
    });
    
    $('#searchIcon').on('click', function () {
        if ($('#scrollPanel').is(':visible')) {
            const bar = $('#dynamicSearchBar');
            bar.slideToggle(200);
            if (bar.is(':visible')) {
                $('#dynamicSearchInput').focus();
            }
        }
    });

    $('#clearSearch').on('click', function () {
        $('#dynamicSearchInput').val('');
        searchKeyword = '';
        pageManager.reset();
    });
    
    $('#scrollPanel').on('click', function () {
        $('#dynamicSearchBar').slideUp(200);
    });

    showPosts();

    Posts_API.start_Periodic_Refresh(async () => { await pageManager.update(); });
}

function showPosts() {
    $("#actionTitle").text("Fil de nouvelles");
    $("#scrollPanel").show();
    $('#abort').hide();
    $('#commitCheck').hide(); 
    $('#postForm').hide();
    $('#aboutContainer').hide();
    $("#createPost").show();
    $('#searchIcon').show();
    $('#categoriesMenu').show();
    Posts_API.resume_Periodic_Refresh();
}

function hidePosts() {
    $("#scrollPanel").hide();
    $("#createPost").hide();
    $('#searchIcon').hide();
    $('#categoriesMenu').hide();
    $("#abort").show();
    $('#commitCheck').show();
    $('#dynamicSearchBar').slideUp(200);
    Posts_API.stop_Periodic_Refresh();
}

function renderAbout() {
    hidePosts();
    $("#actionTitle").text("À propos...");
    $("#aboutContainer").show();
    $('#abort').show();
    $('#commitCheck').hide(); 
}

function updateDropDownMenu() {
    let DDMenu = $("#DDMenu");
    DDMenu.empty();
    
    if (categories.length > 0) {
        let selectClass = selectedCategory === "" ? "fa-check" : "fa-fw";
        DDMenu.append($(`
            <div class="dropdown-item menuItemLayout" id="allCatCmd">
                <i class="menuIcon fa ${selectClass} mx-2"></i> Toutes les catégories
            </div>
        `));
        DDMenu.append($(`<div class="dropdown-divider"></div>`));
        categories.forEach(category => {
            selectClass = selectedCategory === category ? "fa-check" : "fa-fw";
            DDMenu.append($(`
                <div class="dropdown-item menuItemLayout category">
                    <i class="menuIcon fa ${selectClass} mx-2"></i> ${category}
                </div>
            `));
        })
        DDMenu.append($(`<div class="dropdown-divider"></div>`));
    }
    
    DDMenu.append($(`
        <div class="dropdown-item menuItemLayout" id="aboutCmd">
            <i class="menuIcon fa fa-info-circle mx-2"></i> À propos...
        </div>
    `));
    
    $('#aboutCmd').on("click", function () {
        renderAbout();
    });
    $('#allCatCmd').on("click", function () {
        showPosts();
        selectedCategory = "";
        updateDropDownMenu();
        pageManager.reset();
    });
    $('.category').on("click", function () {
        showPosts();
        selectedCategory = $(this).text().trim();
        updateDropDownMenu();
        pageManager.reset();
    });
}

async function compileCategories() {
    categories = [];
    let response = await Posts_API.GetQuery("?select=Category&sort=Category");
    if (!Posts_API.error) {
        let items = response.data;
        if (items != null) {
            items.forEach(item => {
                if (!categories.includes(item.Category))
                    categories.push(item.Category);
            })
            updateDropDownMenu();
        }
    }
}

function highlight(text, elem) {
    text = text.trim();
    if (text.length >= minKeywordLenth) {
        var innerHTML = elem.innerHTML;
        let startIndex = 0;
        while (startIndex < innerHTML.length) {
            var normalizedHtml = innerHTML.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            var normalizedText = text.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            var index = normalizedHtml.indexOf(normalizedText, startIndex);
            let highLightedText = "";
            if (index >= startIndex) {
                highLightedText = "<span class='highlight'>" + innerHTML.substring(index, index + text.length) + "</span>";
                innerHTML = innerHTML.substring(0, index) + highLightedText + innerHTML.substring(index + text.length);
                startIndex = index + highLightedText.length + 1;
            } else
                startIndex = innerHTML.length + 1;
        }
        elem.innerHTML = innerHTML;
    }
}

function highlightKeywords() {
    if (showKeywords && searchKeyword.trim() !== "") {
        let keywords = searchKeyword.split(' ');
        if (keywords.length > 0) {
            keywords.forEach(key => {
                if (key.trim() !== "") {
                    let titles = document.getElementsByClassName('PostTitle');
                    Array.from(titles).forEach(title => {
                        highlight(key, title);
                    });
                    let texts = document.getElementsByClassName('PostText');
                    Array.from(texts).forEach(text => {
                        highlight(key, text);
                    });
                }
            });
        }
    }
}

function highlightKeyword(text, keyword) {
    return text;
}

async function renderPosts(container, queryString) {
    deleteError();
    let endOfData = false;
    queryString += "&sort=creation";
    if (selectedCategory != "") queryString += "&Category=" + selectedCategory;
    addWaitingGif();
    compileCategories();
    let response = await Posts_API.Get(queryString);
    if (!Posts_API.error) {
        let Posts = response.data;
        if (Posts.length > 0) {
            Posts.forEach(Post => {
                let shouldDisplay = false;
                
                if (searchKeyword === "") {
                    shouldDisplay = true;
                } else {
                    let keywords = searchKeyword.split(' ').filter(k => k.trim() !== '');
                    shouldDisplay = keywords.some(keyword => 
                        Post.Title.toLowerCase().includes(keyword.toLowerCase()) ||
                        Post.Text.toLowerCase().includes(keyword.toLowerCase())
                    );
                }
                
                if (shouldDisplay) {
                    container.append(renderPost(Post));
                }
            });
            
            
            $(".PostText").removeClass("showExtra").addClass("hideExtra");
            
            highlightKeywords();
            
            $(".editCmd").off();
            $(".editCmd").on("click", function () {
                renderEditPostForm($(this).attr("editPostId"));
            });
            $(".deleteCmd").off();
            $(".deleteCmd").on("click", function () {
                renderDeletePostForm($(this).attr("deletePostId"));
            });
            $(".moreCmd").off();
            $(".moreCmd").on("click", function () {
                let postId = $(this).attr("postId");
                let textElement = $(`#postText${postId}`);
                let icon = $(this);
                
                if (textElement.hasClass("hideExtra")) {
                    textElement.removeClass("hideExtra").addClass("showExtra");
                    icon.removeClass("fa-angle-double-down").addClass("fa-angle-double-up");
                } else {
                    textElement.removeClass("showExtra").addClass("hideExtra");
                    icon.removeClass("fa-angle-double-up").addClass("fa-angle-double-down");
                }
            });
        } else
            endOfData = true;
    } else {
        renderError(Posts_API.currentHttpError);
    }
    removeWaitingGif();
    return endOfData;
}

function renderError(message) {
    hidePosts();
    $("#actionTitle").text("Erreur du serveur...");
    $("#errorContainer").show();
    $("#errorContainer").append($(`<div>${message}</div>`));
    $('#abort').show();
    $('#saveForm').hide();
}

function deleteError() {
    $("#errorContainer").empty();
}

function renderCreatePostForm() {
    renderPostForm();
}

async function renderEditPostForm(id) {
    addWaitingGif();
    let response = await Posts_API.Get(id)
    if (!Posts_API.error) {
        let Post = response.data;
        if (Post !== null)
            renderPostForm(Post);
        else
            renderError("Post introuvable!");
    } else {
        renderError(Posts_API.currentHttpError);
    }
    removeWaitingGif();
}

async function saveOrDeletePost() {
    console.log("saveOrDeletePost called");
    console.log("currentPostOperation:", currentPostOperation);
    
    if (currentPostOperation) {
        if ($('#PostForm').length > 0) {
            console.log("Form found, triggering submit");
            let form = $('#PostForm')[0];
            if (form.reportValidity()) {
                console.log("Form is valid, executing operation");
                await currentPostOperation();
            } else {
                console.log("Form validation failed");
            }
        } else {
            console.log("No form, executing operation directly");
            await currentPostOperation();
        }
    } else {
        console.log("No operation defined");
    }
}

async function renderDeletePostForm(id) {
    hidePosts();
    $("#actionTitle").text("Retrait");
    $('#postForm').show();
    $('#postForm').empty();
    let response = await Posts_API.Get(id)
    if (!Posts_API.error) {
        let Post = response.data;
        if (Post !== null) {
            $("#postForm").append(`
            <div class="PostdeleteForm">
                <div class="PostRow" id=${Post.Id}">
                    <div class="PostContainer noselect">
                        ${renderPostContent(Post, false)}
                    </div>
                </div>   
            </div>    
            `);
            
            currentPostOperation = async function() {
                await Posts_API.Delete(Post.Id);
                if (!Posts_API.error) {
                    showPosts();
                    await pageManager.update();
                    compileCategories();
                }
                else {
                    console.log(Posts_API.currentHttpError)
                    renderError("Une erreur est survenue!");
                }
            };
        } else {
            renderError("Post introuvable!");
        }
    } else
        renderError(Posts_API.currentHttpError);
}

function getFormData($form) {
    const removeTag = new RegExp("(<[a-zA-Z0-9]+>)|(</[a-zA-Z0-9]+>)", "g");
    var jsonObject = {};
    $.each($form.serializeArray(), (index, control) => {
        jsonObject[control.name] = control.value.replace(removeTag, "");
    });
    return jsonObject;
}

function newPost() {
    Post = {};
    Post.Id = 0;
    Post.Title = "";
    Post.Text = "";
    Post.Category = "";
    Post.Image = "";
    Post.Creation = Date.now();
    Post.ShowCreationDate = true;
    return Post;
}

function renderPostForm(Post = null) {
    hidePosts();
    let create = Post == null;
    if (create) Post = newPost();

    $("#actionTitle").text(create ? "Ajout" : "Modification");
    $("#postForm").show();
    $("#postForm").empty();

    $("#postForm").append(`
        <form class="form" id="PostForm">
            <input type="hidden" name="Id" value="${Post.Id}"/>
            <input type="hidden" name="Creation" value="${Post.Creation}"/>

            <label for="Category" class="form-label">Catégorie </label>
            <input class="form-control" name="Category" id="Category" placeholder="Catégorie" required value="${Post.Category}" />

            <label for="Title" class="form-label">Titre </label>
            <input class="form-control Alpha" name="Title" id="Title" placeholder="Titre" required value="${Post.Title}" />

            <label for="Text" class="form-label">Texte </label>
            <textarea class="form-control" name="Text" id="Text" placeholder="Texte de la nouvelle" rows="5" required>${Post.Text}</textarea>

            <label for="Image" class="form-label">Image </label>
            <div class='imageUploader' 
                 newImage='${create}' 
                 controlId='Image' 
                 imageSrc='${create ? "/wwwroot/PostsApp/news-logo-upload.png" : Post.Image}' 
                 waitingImage="Loading_icon.gif">
            </div>
            ${!create ? `
            <div class="form-check mt-2">
                <input class="form-check-input" type="checkbox" id="showCreationDate" ${Post.ShowCreationDate !== false ? 'checked' : ''}>
                <label class="form-check-label" for="showCreationDate">
                    Conserver la date de création
                </label>
            </div>
            ` : ''}
        </form>
    `);

    initFormValidation();
    initImageUploaders();

    currentPostOperation = async function() {
        let Post = getFormData($("#PostForm"));
        Post.Image = $('#Image').val();
        
        if (create) {
            Post.Creation = Date.now();
            Post.ShowCreationDate = true;
        } else {
            Post.ShowCreationDate = $('#showCreationDate').is(':checked');
        }
        
        Post = await Posts_API.Save(Post, create);
        if (!Posts_API.error) {
            showPosts();
            await pageManager.update();
            compileCategories();
            pageManager.scrollToElem(Post.Id);
        } else {
            renderError("Une erreur est survenue!");
        }
    };
}

function formatDate(timestamp) {
 return convertToFrenchDate(timestamp)
}

function renderPostContent(Post, showMoreButton = true) {
    let title = highlightKeyword(Post.Title, searchKeyword);
    let text = highlightKeyword(Post.Text, searchKeyword);
    let imageUrl = Post.Image && Post.Image.trim() !== "" ? Post.Image : "/wwwroot/PostsApp/news-logo-upload.png";
    let showDate = Post.ShowCreationDate !== false;

    return `
        <div class="PostLayout">
            <div class="PostHeader">
                <span class="PostCategory">${Post.Category}</span>
            </div>
            <h3 class="PostTitle">${title}</h3>
            <img src="${imageUrl}" class="PostImage" alt="${Post.Title}">
            ${showDate ? `<span class="PostDate">${formatDate(Post.Creation)}</span>` : ''}
            
            
            <p class="PostText ${showMoreButton ? 'hideExtra' : 'showExtra'}" id="postText${Post.Id}">${text}</p>

            ${showMoreButton ? `
            <div style="text-align: center; margin-top: 10px;">
                <span class="moreCmd fas fa-angle-double-down"
                      postId="${Post.Id}"
                      title="Voir plus"
                      style="cursor: pointer; font-size: 0.9em; color: #007bff;">
                </span>
            </div>` : ''}
        </div>
    `;
}


function renderPost(Post) {
    return $(`
     <div class="PostRow" id='${Post.Id}'>
        <div class="PostContainer noselect">
            ${renderPostContent(Post)}
            <div class="PostCommandPanel">
                <span class="editCmd cmdIcon fa fa-pencil" editPostId="${Post.Id}" title="Modifier ${Post.Title}"></span>
                <span class="deleteCmd cmdIcon fa fa-trash" deletePostId="${Post.Id}" title="Effacer ${Post.Title}"></span>
            </div>
        </div>
    </div>           
    `);
}
